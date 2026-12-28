package br.com.lembra.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** RealServerTest repeats the deletion with real cookies. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class AccountDeletionTest {
    private static final String URL = "/api/auth/account/deletion";
    private static final String PASSWORD = "segredo-123";

    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;
    @Autowired
    TransactionTemplate transaction;

    @Test
    void needsLoginCsrfAndTheRightPassword() throws Exception {
        Cookie me = enter("register", "senha@teste.local");
        long id = brokerId("senha@teste.local");
        send(post(URL), null, deletion(id, PASSWORD)).andExpect(status().isUnauthorized());
        mvc.perform(post(URL).cookie(me).contentType(MediaType.APPLICATION_JSON).content(deletion(id, PASSWORD).replace('\'', '"'))).andExpect(status().isForbidden());
        send(post(URL), me, deletion(id, "errada")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.password").value("Senha incorreta."));
        for (String blank : new String[] {deletion(id, " "), "{'brokerId':" + id + "}"})
            send(post(URL), me, blank).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.password").value("Informe sua senha."));
        mvc.perform(get("/api/auth/me").cookie(me)).andExpect(status().isOk());
    }

    /** Another tab logged in to a different account, so the session is no longer the one of the screen. */
    @Test
    void deletesOnlyTheAccountTheScreenWasOpenedFor() throws Exception {
        enter("register", "aba1@teste.local");
        Cookie session = enter("register", "aba2@teste.local"); // same password
        long first = brokerId("aba1@teste.local");
        long second = brokerId("aba2@teste.local");
        for (int i = 0; i < 11; i++) send(post(URL), session, deletion(first, PASSWORD)).andExpect(status().isUnauthorized()); // never counts as an attempt
        send(post(URL), session, "{'password':'" + PASSWORD + "'}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.brokerId").exists());
        assertThat(sql.sql("select id from broker where id in (?, ?)").params(first, second).query(Long.class).list()).containsExactlyInAnyOrder(first, second);
        send(post(URL), session, deletion(second, PASSWORD)).andExpect(status().isNoContent());
    }

    @Test
    void guessingThePasswordIsBlocked() throws Exception {
        Cookie me = enter("register", "palpite@teste.local");
        long id = brokerId("palpite@teste.local");
        for (int i = 0; i < 10; i++) send(post(URL), me, deletion(id, "errada")).andExpect(status().isBadRequest());
        send(post(URL), me, deletion(id, PASSWORD)).andExpect(status().isTooManyRequests());
        mvc.perform(get("/api/auth/me").cookie(me)).andExpect(status().isOk());
    }

    @Test
    void erasesEverythingOfThisBrokerOnly() throws Exception {
        Cookie computer = enter("register", "sai@teste.local");
        Cookie phone = enter("login", "sai@teste.local");
        Cookie other = enter("register", "fica@teste.local");
        long leaving = fill("sai@teste.local", computer);
        long staying = fill("fica@teste.local", other);
        List<String> tables = sql.sql("select table_name from information_schema.columns where table_schema = 'public' and column_name = 'broker_id'")
                .query(String.class).list();
        assertThat(tables).contains("person", "company", "reminder_settings", "photo_reading");
        for (String table : tables) assertThat(rows(table, leaving)).as(table).isPositive();
        assertThat(sessions(leaving)).isEqualTo(2);

        send(post(URL), computer, deletion(leaving, PASSWORD)).andExpect(status().isNoContent());

        for (String table : tables) {
            assertThat(rows(table, leaving)).as(table).isZero();
            assertThat(rows(table, staying)).as(table).isPositive();
        }
        assertThat(sql.sql("select id from broker where id in (?, ?)").params(leaving, staying).query(Long.class).list()).containsExactly(staying);
        assertThat(sessions(leaving)).isZero();
        for (Cookie device : new Cookie[] {computer, phone}) mvc.perform(get("/api/auth/me").cookie(device)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/people").cookie(other)).andExpect(jsonPath("$.total").value(4));

        Cookie again = enter("register", "sai@teste.local");
        mvc.perform(get("/api/people").cookie(again)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
    }

    /** Takes the locks in the order PhotoReader does, with the deletion arriving in the middle. */
    @Test
    void doesNotDeadlockWithAPhotoBeingCounted() throws Exception {
        Cookie me = enter("register", "foto@teste.local");
        long id = brokerId("foto@teste.local");
        var result = new CompletableFuture<Integer>();
        transaction.executeWithoutResult(t -> {
            sql.sql("lock table photo_reading in share row exclusive mode").update();
            Thread.startVirtualThread(() -> {
                try {
                    result.complete(send(post(URL), me, deletion(id, PASSWORD)).andReturn().getResponse().getStatus());
                } catch (Throwable e) {
                    result.completeExceptionally(e);
                }
            });
            waitUntilSomeoneIsBlocked();
            countPhoto(id);
        });
        assertThat(result.get(20, TimeUnit.SECONDS)).isEqualTo(204);
        assertThat(rows("photo_reading", id)).isZero();
    }

    @Test
    void pagesOpenWithoutLogin() throws Exception {
        for (String page : new String[] {"/privacidade", "/conta"})
            mvc.perform(get(page)).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
    }

    private static String deletion(long brokerId, String password) { return "{'brokerId':" + brokerId + ",'password':'" + password + "'}"; }

    private void waitUntilSomeoneIsBlocked() {
        long limit = System.nanoTime() + Duration.ofSeconds(20).toNanos();
        while (sql.sql("select count(*) from pg_locks where not granted").query(Integer.class).single() == 0) {
            assertThat(System.nanoTime()).as("the deletion never waited").isLessThan(limit);
            Thread.onSpinWait();
        }
    }

    private long fill(String email, Cookie session) throws Exception {
        send(post("/api/samples"), session, "{}").andExpect(status().isNoContent());
        send(put("/api/reminders"), session, "{'personMonths':5,'companyMonths':3}").andExpect(status().isOk());
        long id = brokerId(email);
        countPhoto(id);
        sql.sql("insert into account_token (hash, broker_id, purpose, expires_at) values (?, ?, 'EMAIL', now())").params(email, id).update();
        return id;
    }

    private void countPhoto(long brokerId) {
        sql.sql("insert into photo_reading (broker_id, day, count) values (?, current_date, 1)").param(brokerId).update();
    }

    private long brokerId(String email) { return sql.sql("select id from broker where email = ?").param(email).query(Long.class).single(); }

    private int rows(String table, long brokerId) {
        return sql.sql("select count(*) from " + table + " where broker_id = ?").param(brokerId).query(Integer.class).single();
    }

    private int sessions(long brokerId) {
        return sql.sql("select count(*) from spring_session where principal_name = ?").param(Long.toString(brokerId)).query(Integer.class).single();
    }

    /** "register" or "login". */
    private Cookie enter(String action, String email) throws Exception {
        return send(post("/api/auth/" + action), null, "{'name':'Teste','email':'" + email + "','password':'segredo-123'}")
                .andExpect(status().is2xxSuccessful()).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions send(MockHttpServletRequestBuilder req, Cookie session, String json) throws Exception {
        if (session != null) req.cookie(session);
        return mvc.perform(req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }
}
