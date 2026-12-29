package br.com.lembra.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.mail.Message.RecipientType;
import jakarta.servlet.http.Cookie;
import java.lang.reflect.Field;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Password recovery and email confirmation, with a fake mail server. Each test starts with no attempts counted and uses its own address. */
@SpringBootTest(properties = {"lembra.mail.host=127.0.0.1", "lembra.mail.from=crm@teste.local", "lembra.mail.require-tls=false",
        "lembra.site-url=https://crm.teste.local/"})
@AutoConfigureMockMvc
@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
class EmailLinkTest {
    private static final String FORGOT = "/api/auth/password/forgot", RESET = "/api/auth/password/reset";
    private static final String CONFIRM = "/api/auth/email/confirm", RESEND = "/api/auth/email/confirmation";
    private static final String OLD = "segredo-123", NEW = "outra-senha-456";

    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");
    static final FakeSmtp smtp = new FakeSmtp();
    private static int tests;

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;
    @Autowired
    TransactionTemplate transaction;
    @Autowired
    BrokerSessions sessions;
    @Autowired
    BrokerRepository brokers;
    @Autowired
    AccountTokens tokens;
    @Autowired
    Mailer mailer;
    @Autowired
    EmailLinkThrottle emailThrottle;
    @Autowired
    LoginThrottle loginThrottle;
    @Autowired
    SignUpGate signUpGate;

    private String address;

    /** Also creates an account as it was before V7. */
    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry settings) {
        settings.add("lembra.mail.port", smtp::port);
        var source = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
        Flyway.configure().dataSource(source).target("6").load().migrate();
        JdbcClient.create(source).sql("insert into broker (name, email, password_hash) values ('Antiga', 'antiga@teste.local', ?)")
                .param(new BCryptPasswordEncoder().encode(OLD)).update();
    }

    /**
     * Two keys may share a slot of a counter (see AttemptCounter), and the salt changes on every run. Attempts left by
     * earlier tests would then, now and then, block an address or email that has not reached any limit.
     */
    @BeforeEach
    void forgetAttempts() throws IllegalAccessException {
        for (Object limits : new Object[] {emailThrottle, loginThrottle, signUpGate})
            for (Field field : limits.getClass().getDeclaredFields())
                if (field.getType() == AttemptCounter.class) {
                    field.setAccessible(true);
                    Arrays.fill((int[]) ReflectionTestUtils.getField(field.get(limits), "counts"), 0);
                }
    }

    @BeforeEach
    void newAddress() {
        address = "10.9.0." + ++tests;
        smtp.mails.clear();
    }

    @Test
    void accountFromBeforeV7LogsInConfirmsAndRecoversThePassword() throws Exception {
        Cookie me = login("antiga@teste.local", OLD);
        accountIsConfirmed(me, false);
        resend(me, "antiga@teste.local").andExpect(status().isAccepted());
        send(CONFIRM, me, token(smtp.next().secret())).andExpect(status().isNoContent());
        accountIsConfirmed(me, true);
        reset(forgot("antiga@teste.local"), NEW).andExpect(status().isNoContent());
        login("antiga@teste.local", NEW);
    }

    @Test
    void emailsHaveTheAgreedTextAndNoName() throws Exception {
        Cookie me = signUp("texto@teste.local");
        FakeSmtp.Mail confirmation = smtp.next();
        assertThat(confirmation.recipients()).containsExactly("texto@teste.local");
        assertThat(confirmation.message().getSubject()).isEqualTo("Confirme seu e-mail no Lembra");
        assertThat(confirmation.message().getFrom()[0]).hasToString("Lembra <crm@teste.local>");
        assertThat(confirmation.message().getRecipients(RecipientType.TO)).hasSize(1);
        assertThat(confirmation.message().getContentType()).startsWithIgnoringCase("text/plain; charset=utf-8");
        assertThat(confirmation.text()).startsWith("Olá!\n\nEste e-mail foi usado para criar uma conta no Lembra.")
                .containsPattern("\nhttps://crm\\.teste\\.local/confirmar-email#[0-9a-f]{64}\n").endsWith("Lembra\nhttps://crm.teste.local\n")
                .doesNotContain("Corretora Teste", "{");
        send(CONFIRM, me, token(confirmation.secret())).andExpect(status().isNoContent());

        ask("texto@teste.local").andExpect(status().isAccepted());
        FakeSmtp.Mail password = smtp.next();
        assertThat(password.message().getSubject()).isEqualTo("Crie uma senha nova no Lembra");
        assertThat(password.text()).containsPattern("\nhttps://crm\\.teste\\.local/nova-senha#[0-9a-f]{64}\n")
                .contains("vale por 1 hora").doesNotContain("Corretora Teste", "{");
    }

    /** The queue sends in order, so when the last email arrives the others were already decided. */
    @Test
    void forgotAnswersTheSameAndOnlyAConfirmedEmailGetsTheLink() throws Exception {
        confirmed("confirmado@teste.local");
        signUp("pendente@teste.local");
        smtp.next();
        List<String> answers = new ArrayList<>();
        for (String email : new String[] {"ninguem@teste.local", "pendente@teste.local", "Confirmado@TESTE.local"}) {
            MockHttpServletResponse r = ask(email).andExpect(status().isAccepted()).andReturn().getResponse();
            answers.add(r.getContentAsString() + r.getHeaderNames().stream().filter(h -> !h.equals("Set-Cookie")).map(h -> h + r.getHeaders(h)).toList());
        }
        assertThat(answers.stream().distinct()).hasSize(1);
        assertThat(smtp.next().recipients()).containsExactly("confirmado@teste.local");
        assertThat(smtp.mails).isEmpty();
        assertThat(tokens("pendente@teste.local", "PASSWORD")).isEmpty();
        for (String[] c : new String[][] {{"", "Informe seu e-mail."}, {"abc", "E-mail inválido."}})
            ask(c[0]).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.email").value(c[1]));
    }

    @Test
    void resetChangesThePasswordOnceAndEndsEverySession() throws Exception {
        Cookie computer = confirmed("troca@teste.local"), phone = login("troca@teste.local", OLD);
        Cookie other = signUp("vizinha@teste.local");
        smtp.next();
        String secret = forgot("troca@teste.local");
        for (String[] c : new String[][] {{"", "Crie uma senha."}, {"curta", "Use pelo menos 8 caracteres."}, {"ã".repeat(37), "Use uma senha menor."}})
            reset(secret, c[0]).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.password").value(c[1])).andExpect(jsonPath("$.fields.token").doesNotExist());

        send(RESET, computer, "{'token':'" + secret + "','password':'" + NEW + "'}").andExpect(status().isNoContent()); // opened while logged in

        for (Cookie device : new Cookie[] {computer, phone}) mvc.perform(get("/api/auth/me").cookie(device)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").cookie(other)).andExpect(status().isOk());
        tryLogin("troca@teste.local", OLD).andExpect(status().isBadRequest());
        login("troca@teste.local", NEW);
        assertThat(tokens("troca@teste.local", "PASSWORD")).isEmpty();
        resetIsRefused(secret);
        for (String body : new String[] {"{'password':'outra-senha-456'}", "{'token':null,'password':'outra-senha-456'}"})
            send(RESET, null, body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.token").exists());
    }

    /** Whoever asks for a new password usually tried many before. */
    @Test
    void newPasswordWorksEvenAfterTooManyWrongOnes() throws Exception {
        confirmed("tentou@teste.local");
        for (int i = 0; i < 10; i++) tryLogin("tentou@teste.local", "errada").andExpect(status().isBadRequest());
        tryLogin("tentou@teste.local", OLD).andExpect(status().isTooManyRequests());
        reset(forgot("tentou@teste.local"), NEW).andExpect(status().isNoContent());
        login("tentou@teste.local", NEW);
    }

    @Test
    void earlierLinksWorkUntilOneIsUsedAndLinksExpire() throws Exception {
        Cookie me = signUp("prazo@teste.local");
        String first = smtp.next().secret();
        resend(me, "prazo@teste.local").andExpect(status().isAccepted());
        String second = smtp.next().secret();
        assertThat(secondsLeft("prazo@teste.local")).isBetween(7 * 86400 - 60, 7 * 86400);
        expire("prazo@teste.local");
        confirmIsRefused(me, second);
        assertThat(tokens("prazo@teste.local", "EMAIL")).hasSize(2);
        resend(me, "prazo@teste.local").andExpect(status().isAccepted());
        String third = smtp.next().secret();
        assertThat(tokens("prazo@teste.local", "EMAIL")).hasSize(1); // the expired ones are gone
        resend(me, "prazo@teste.local").andExpect(status().isAccepted());
        String fourth = smtp.next().secret();
        confirmIsRefused(me, first);
        send(CONFIRM, me, token(third)).andExpect(status().isNoContent());
        confirmIsRefused(me, fourth);

        String old = forgot("prazo@teste.local"), current = forgot("prazo@teste.local");
        assertThat(secondsLeft("prazo@teste.local")).isBetween(3600 - 60, 3600);
        expire("prazo@teste.local");
        resetIsRefused(current);
        login("prazo@teste.local", OLD);
        resetIsRefused(old);
        old = forgot("prazo@teste.local");
        current = forgot("prazo@teste.local");
        reset(old, NEW).andExpect(status().isNoContent());
        resetIsRefused(current);
        login("prazo@teste.local", NEW);
    }

    /** With a mail server that hangs, invented addresses must neither fill the queue nor use up the limit for everyone. */
    @Test
    void inventedAddressesDoNotStopRealEmails(CapturedOutput log) throws Exception {
        confirmed("presa@teste.local");
        confirmed("real@teste.local");
        smtp.silent = true;
        try {
            ask("presa@teste.local").andExpect(status().isAccepted());
            for (int i = 0; i < 400; i++) {
                address = "10.11.0." + i / 10; // half the limit, so two addresses sharing a slot still pass
                ask("inventado" + i + "@teste.local").andExpect(status().isAccepted());
            }
        } finally {
            smtp.silent = false;
        }
        address = "10.11.1.1";
        ask("real@teste.local").andExpect(status().isAccepted());
        assertThat(smtp.next().recipients()).containsExactly("real@teste.local");
        assertThat(log.getAll()).doesNotContain("Too many emails waiting");
    }

    @Test
    void theLimitForEveryoneCountsOnlyWhatIsSentAndSkipsInSilence(CapturedOutput log) throws Exception {
        confirmed("total@teste.local");
        var emails = new AccountEmails(brokers, tokens, new EmailLinkThrottle(1, 1, 1, 1, 1, 2, 1), mailer, "https://crm.teste.local");
        for (int i = 0; i < 10; i++) emails.sendPasswordLink("inventado" + i + "@teste.local");
        for (int i = 0; i < 3; i++) emails.sendPasswordLink("total@teste.local");
        emails.stop(); // waits for the queue
        assertThat(smtp.mails).hasSize(2);
        assertThat(tokens("total@teste.local", "PASSWORD")).hasSize(2);
        assertThat(log.getAll()).containsOnlyOnce("Could not send an email: TooManyAttemptsException").doesNotContain("total@teste.local");
    }

    /** Someone who keeps asking for a new password for this address, even from the same network. */
    @Test
    void strangersCannotUseUpTheOwnersResend() throws Exception {
        Cookie me = signUp("dona@teste.local");
        smtp.next();
        String own = address;
        for (int i = 0; i < 10; i++) {
            address = i < 5 ? own : "10.12.0.1";
            ask("dona@teste.local").andExpect(status().isAccepted());
        }
        address = own;
        ask("dona@teste.local").andExpect(status().isTooManyRequests());
        resend(me, "dona@teste.local").andExpect(status().isAccepted());
        assertThat(smtp.next().text()).contains("/confirmar-email#");
    }

    @Test
    void signingUpAgainAndAgainDoesNotFloodTheMailbox() throws Exception {
        Cookie me = null;
        for (int i = 0; i < 5; i++) {
            sql.sql("delete from broker where email = 'vitima@teste.local'").update();
            me = signUp("vitima@teste.local");
            if (i < 3) smtp.next();
        }
        resend(me, "vitima@teste.local").andExpect(status().isAccepted());
        smtp.next();
        assertThat(smtp.mails).isEmpty(); // the emails leave in order, so the two skipped ones would have come before
        assertThat(tokens("vitima@teste.local", "EMAIL")).hasSize(1);
    }

    @Test
    void resendIsOnlyForTheAccountOnTheScreen() throws Exception {
        signUp("tela1@teste.local");
        Cookie second = signUp("tela2@teste.local");
        smtp.next();
        smtp.next();
        for (int i = 0; i < 6; i++) resend(second, "tela1@teste.local").andExpect(status().isUnauthorized()); // never counts
        send(RESEND, second, "{}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.brokerId").exists());
        resend(second, "tela2@teste.local").andExpect(status().isAccepted());
        assertThat(smtp.next().recipients()).containsExactly("tela2@teste.local");
        assertThat(smtp.mails).isEmpty();
    }

    @Test
    void confirmingNeedsTheSessionOfTheRightAccount() throws Exception {
        Cookie owner = signUp("certa@teste.local");
        String secret = smtp.next().secret();
        Cookie other = signUp("errada@teste.local");
        smtp.next();
        send(CONFIRM, null, token(secret)).andExpect(status().isUnauthorized());
        send(RESEND, null, "{}").andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/account")).andExpect(status().isUnauthorized());
        confirmIsRefused(other, secret);
        accountIsConfirmed(owner, false);
        accountIsConfirmed(other, false);
        resetIsRefused(secret); // the wrong kind of link

        send(CONFIRM, owner, token(secret)).andExpect(status().isNoContent());
        accountIsConfirmed(owner, true);
        accountIsConfirmed(other, false);
        confirmIsRefused(owner, secret);
        send(CONFIRM, owner, "{}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.token").exists());
        confirmIsRefused(owner, forgot("certa@teste.local"));
        resend(owner, "certa@teste.local").andExpect(status().isAccepted());
        ask("certa@teste.local").andExpect(status().isAccepted());
        assertThat(smtp.next().text()).contains("/nova-senha#"); // nothing for the confirmation asked just before
    }

    @Test
    void everyPostNeedsCsrf() throws Exception {
        for (String url : new String[] {FORGOT, RESET, CONFIRM, RESEND})
            mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
    }

    @Test
    void simultaneousUseOfOneLinkWorksOnce() throws Exception {
        Cookie me = signUp("corrida@teste.local");
        String confirmation = token(smtp.next().secret());
        assertThat(concurrently(8, i -> send(CONFIRM, me, confirmation))).containsOnlyOnce(204).containsOnly(204, 400);
        String secret = forgot("corrida@teste.local");
        List<Integer> answers = concurrently(8, i -> reset(secret, "senha-numero-" + i));
        assertThat(answers).containsOnlyOnce(204).containsOnly(204, 400);
        login("corrida@teste.local", "senha-numero-" + answers.indexOf(204));
    }

    @Test
    void simultaneousUseOfDifferentLinksWorksOnce() throws Exception {
        Cookie me = signUp("corrida2@teste.local");
        List<String> links = new ArrayList<>(List.of(smtp.next().secret()));
        for (int i = 0; i < 3; i++) {
            resend(me, "corrida2@teste.local").andExpect(status().isAccepted());
            links.add(smtp.next().secret());
        }
        assertThat(concurrently(4, i -> send(CONFIRM, me, token(links.get(i))))).containsOnlyOnce(204).containsOnly(204, 400);
        links.clear();
        for (int i = 0; i < 4; i++) links.add(forgot("corrida2@teste.local"));
        List<Integer> answers = concurrently(4, i -> reset(links.get(i), "senha-numero-" + i));
        assertThat(answers).containsOnlyOnce(204).containsOnly(204, 400);
        login("corrida2@teste.local", "senha-numero-" + answers.indexOf(204));
    }

    @Test
    void onlyTheHashIsStoredAndLogsHaveNoSecrets(CapturedOutput log) throws Exception {
        Cookie me = signUp("sigilo@teste.local");
        String confirmation = smtp.next().secret();
        assertThat(tokens("sigilo@teste.local", "EMAIL")).singleElement().asString().hasSize(64).isNotEqualTo(confirmation);
        send(CONFIRM, me, token(confirmation)).andExpect(status().isNoContent());
        String secret = forgot("sigilo@teste.local");
        assertThat(sql.sql("select t::text from account_token t").query(String.class).list()).isNotEmpty().noneMatch(row -> row.contains(secret));
        reset(secret, NEW).andExpect(status().isNoContent());
        resetIsRefused(secret);
        assertThat(log.getAll()).doesNotContain(confirmation, secret, NEW, "sigilo@teste.local");
    }

    @Test
    void mailServerDownOrSilentNeverReachesTheVisitor(CapturedOutput log) throws Exception {
        confirmed("queda@teste.local");
        smtp.stop();
        try {
            signUp("semcorreio@teste.local");
            ask("queda@teste.local").andExpect(status().isAccepted());
            mvc.perform(get("/actuator/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
            waitUntil(() -> log.getAll().split("Could not send an email: ConnectException", -1).length > 2);
        } finally {
            smtp.start();
        }
        assertThat(log.getAll()).doesNotContain("queda@teste.local", "semcorreio@teste.local", "\tat ");

        smtp.silent = true;
        try {
            for (String email : new String[] {"queda@teste.local", "ninguem2@teste.local"}) {
                long start = System.nanoTime();
                ask(email).andExpect(status().isAccepted());
                assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(5)); // giving up takes 10
            }
            waitUntil(() -> log.getAll().contains("SocketTimeoutException"));
        } finally {
            smtp.silent = false;
        }
        forgot("queda@teste.local"); // the queue goes on
    }

    @Test
    void askingAndTryingAreLimitedWithoutRevealingAccounts() throws Exception {
        confirmed("limite@teste.local");
        String own = address;
        for (String email : new String[] {"limite@teste.local", "inexistente@teste.local"}) {
            address = "10.10.0." + email.length();
            for (int i = 0; i < 5; i++) ask(email).andExpect(status().isAccepted());
            ask(email).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.message").value("Muitas tentativas. Tente de novo em 15 minutos."));
            for (int i = 0; i < 5; i++) {
                address = "10.10.1." + i;
                ask(email).andExpect(status().isAccepted());
            }
            address = "10.10.1.9";
            ask(email).andExpect(status().isTooManyRequests());
        }
        for (int i = 0; i < 10; i++) assertThat(smtp.next().recipients()).containsExactly("limite@teste.local");

        address = "10.10.2.1";
        for (int i = 0; i < 20; i++) ask("varios" + i + "@teste.local").andExpect(status().isAccepted());
        ask("varios@teste.local").andExpect(status().isTooManyRequests());

        address = own;
        Cookie me = signUp("reenvio@teste.local");
        smtp.next();
        for (int i = 0; i < 5; i++) {
            resend(me, "reenvio@teste.local").andExpect(status().isAccepted());
            smtp.next();
        }
        resend(me, "reenvio@teste.local").andExpect(status().isTooManyRequests());
        for (int i = 0; i < 49; i++) reset("palpite" + i, NEW).andExpect(status().isBadRequest()); // the first of the 50 confirmed the email above
        reset("palpite", NEW).andExpect(status().isTooManyRequests());
        send(CONFIRM, me, token("palpite")).andExpect(status().isTooManyRequests());
        mvc.perform(get("/api/auth/account").cookie(me)).andExpect(status().isOk());
    }

    /** The login reads the old password, then a reset or a deletion finishes before its session exists. */
    @Test
    void loginInFlightDoesNotSurviveAResetOrADeletion() throws Exception {
        for (String change : new String[] {"update broker set password_hash = 'x' where id = ?", "delete from broker where id = ?"}) {
            signUp("emvoo@teste.local");
            smtp.next();
            long id = sql.sql("select id from broker where email = 'emvoo@teste.local'").query(Long.class).single();
            var login = new CompletableFuture<Integer>();
            transaction.executeWithoutResult(t -> {
                sql.sql(change).param(id).update();
                sessions.endAll(id);
                Thread.startVirtualThread(() -> {
                    try {
                        login.complete(tryLogin("emvoo@teste.local", OLD).andReturn().getResponse().getStatus());
                    } catch (Throwable e) {
                        login.completeExceptionally(e);
                    }
                });
                waitUntil(() -> sql.sql("select count(*) from pg_locks where not granted").query(Integer.class).single() > 0);
                assertThat(savedSessions(id)).isEqualTo(1); // the one endAll could not see
            });
            assertThat(login.get(20, TimeUnit.SECONDS)).isEqualTo(400);
            assertThat(savedSessions(id)).isZero();
            sql.sql("delete from broker where id = ?").param(id).update();
        }
    }

    @Test
    void optionsAndPagesAreOpen() throws Exception {
        mvc.perform(get("/api/auth/options")).andExpect(jsonPath("$.emailEnabled").value(true)).andExpect(jsonPath("$.inviteRequired").value(false));
        for (String page : new String[] {"/nova-senha", "/confirmar-email"})
            mvc.perform(get(page)).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
    }

    private Cookie confirmed(String email) throws Exception {
        Cookie me = signUp(email);
        send(CONFIRM, me, token(smtp.next().secret())).andExpect(status().isNoContent());
        return me;
    }

    /** Asks for the link and returns its secret. */
    private String forgot(String email) throws Exception {
        ask(email).andExpect(status().isAccepted());
        return smtp.next().secret();
    }

    private ResultActions ask(String email) throws Exception { return send(FORGOT, null, "{'email':'" + email + "'}"); }

    /** "email" is the account on the screen. */
    private ResultActions resend(Cookie session, String email) throws Exception {
        return send(RESEND, session, "{'brokerId':" + sql.sql("select id from broker where email = ?").param(email).query(Long.class).single() + "}");
    }

    private ResultActions reset(String secret, String password) throws Exception {
        return send(RESET, null, "{'token':'" + secret + "','password':'" + password + "'}");
    }

    private void resetIsRefused(String secret) throws Exception {
        reset(secret, NEW).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.token").exists());
    }

    private void confirmIsRefused(Cookie session, String secret) throws Exception {
        send(CONFIRM, session, token(secret)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.token").exists());
    }

    private void accountIsConfirmed(Cookie session, boolean confirmed) throws Exception {
        mvc.perform(get("/api/auth/account").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.emailConfirmed").value(confirmed)).andExpect(jsonPath("$.emailEnabled").value(true));
    }

    private List<String> tokens(String email, String purpose) {
        return sql.sql("select hash from account_token where purpose = ? and broker_id = (select id from broker where email = ?)")
                .params(purpose, email).query(String.class).list();
    }

    private int savedSessions(long brokerId) {
        return sql.sql("select count(*) from spring_session where principal_name = ?").param(Long.toString(brokerId)).query(Integer.class).single();
    }

    private int secondsLeft(String email) {
        return sql.sql("select extract(epoch from max(expires_at) - now())::int from account_token where broker_id = (select id from broker where email = ?)")
                .param(email).query(Integer.class).single();
    }

    private void expire(String email) {
        sql.sql("update account_token set expires_at = now() where broker_id = (select id from broker where email = ?)").param(email).update();
    }

    private static String token(String secret) { return "{'token':'" + secret + "'}"; }

    private Cookie signUp(String email) throws Exception {
        return send("/api/auth/register", null, "{'name':'Corretora Teste','email':'" + email + "','password':'" + OLD + "'}")
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
    }

    private Cookie login(String email, String password) throws Exception {
        return tryLogin(email, password).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions tryLogin(String email, String password) throws Exception {
        return send("/api/auth/login", null, "{'email':'" + email + "','password':'" + password + "'}");
    }

    private ResultActions send(String url, Cookie session, String json) throws Exception {
        String from = address;
        var req = post(url).with(csrf()).with(r -> { r.setRemoteAddr(from); return r; });
        if (session != null) req.cookie(session);
        return mvc.perform(req.contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }

    private interface Attempt { ResultActions run(int number) throws Exception; }

    /** The status of each attempt, in order. */
    private static List<Integer> concurrently(int times, Attempt attempt) throws Exception {
        var start = new CountDownLatch(1);
        try (var threads = Executors.newFixedThreadPool(times)) {
            List<Future<Integer>> results = new ArrayList<>();
            for (int i = 0; i < times; i++) {
                int number = i;
                results.add(threads.submit(() -> {
                    start.await();
                    return attempt.run(number).andReturn().getResponse().getStatus();
                }));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (var r : results) statuses.add(r.get(20, TimeUnit.SECONDS));
            return statuses;
        }
    }

    private static void waitUntil(BooleanSupplier done) {
        long limit = System.nanoTime() + Duration.ofSeconds(30).toNanos();
        while (!done.getAsBoolean()) {
            assertThat(System.nanoTime()).as("waited too long").isLessThan(limit);
            Thread.onSpinWait();
        }
    }
}
