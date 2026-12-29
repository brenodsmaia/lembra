package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.lembra.common.CalendarRules;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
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
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** "Falei hoje", the agreed return and the talk notes, for people and companies. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
@DirtiesContext
class ConversationTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;
    @Autowired
    TransactionTemplate transaction;

    private final LocalDate today = CalendarRules.today();

    /** A kind of contact: its address, its table (also the column of "conversation" that points to it) and a form. */
    private record Kind(String url, String table, String title, String form) {}

    private static final List<Kind> KINDS = List.of(
            new Kind("/api/people", "person", "Ana", "{'name':'Ana','phone':'21900000001','status':'LEAD'}"),
            new Kind("/api/companies", "company", "Empresa", "{'tradeName':'Empresa','cnpj':'11222333000181','status':'LEAD'}"));

    @Test
    void falouHojeEndsTheReturnAndUndoBringsBackEvenAPastOne() throws Exception {
        Cookie me = signUp("falei@teste.local");
        for (Kind kind : KINDS) {
            LocalDate before = today.minusMonths(4), agreed = today.minusDays(3);
            long id = create(me, kind, before);
            String url = kind.url() + "/" + id;
            setReturn(kind, id, agreed);

            send(post(url + "/conversations"), me, "{}").andExpect(status().isOk())
                    .andExpect(jsonPath("$.contact.lastContact").value(today.toString()))
                    .andExpect(jsonPath("$.contact.returnDate").isEmpty())
                    .andExpect(jsonPath("$.contact.nextContact").value(today.plusMonths(2).toString()))
                    .andExpect(jsonPath("$.conversation").isEmpty())
                    .andExpect(jsonPath("$.previous.lastContact").value(before.toString()))
                    .andExpect(jsonPath("$.previous.returnDate").value(agreed.toString()));
            // Then "Anotar" and save: one undo goes back to before the first tap
            var noted = send(post(url + "/conversations"), me, talk("Combinado", today.plusDays(10))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.contact.returnDate").value(today.plusDays(10).toString()))
                    .andExpect(jsonPath("$.contact.nextContact").value(today.plusDays(10).toString()))
                    .andExpect(jsonPath("$.conversation.text").value("Combinado"))
                    .andExpect(jsonPath("$.conversation.talkedOn").value(today.toString()))
                    .andExpect(jsonPath("$.previous.lastContact").value(today.toString()));
            send(post(url + "/conversations/undo"), me, undo(read(noted, "$.conversation.id"), before, agreed)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.lastContact").value(before.toString()))
                    .andExpect(jsonPath("$.returnDate").value(agreed.toString()))
                    .andExpect(jsonPath("$.nextContact").value(agreed.toString()));
            assertThat(notes(kind, id)).isZero();

            send(post(url + "/conversations/undo"), me, "{'lastContact':'" + before + "'}").andExpect(status().isOk())
                    .andExpect(jsonPath("$.returnDate").isEmpty());
        }
    }

    @Test
    void inputIsCheckedAndNothingIsSaved() throws Exception {
        Cookie me = signUp("regras@teste.local");
        for (Kind kind : KINDS) {
            long id = create(me, kind, today.minusDays(9));
            String url = kind.url() + "/" + id, talks = url + "/conversations";
            String far = "Escolha um dia até dois anos à frente.";
            String[][] refused = {
                {talk("x", today.minusDays(1)), "returnDate", "Escolha um dia de hoje em diante."},
                {talk("x", today.plusYears(2).plusDays(1)), "returnDate", far}};
            for (String[] c : refused)
                send(post(talks), me, c[0]).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(c[2]))
                        .andExpect(jsonPath("$.fields." + c[1]).value(c[2]));
            send(post(talks), me, talk("x".repeat(501), null)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Confira os campos destacados."))
                    .andExpect(jsonPath("$.fields.text").value("Use até 500 caracteres."));
            for (String unreadable : new String[] {"{'returnDate':'2030-02'}", "{'returnDate':'amanhã'}", "{'text':"})
                send(post(talks), me, unreadable).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields").isEmpty());

            String undo = talks + "/undo";
            send(post(undo), me, "{}").andExpect(jsonPath("$.fields.lastContact").value("Informe a data."));
            send(post(undo), me, "{'lastContact':'" + today.plusDays(1) + "'}").andExpect(jsonPath("$.fields.lastContact").value("A data não pode ser futura."));
            send(post(undo), me, "{'lastContact':'1949-12-31'}").andExpect(jsonPath("$.fields.lastContact").value("Confira o ano informado."));
            send(post(undo), me, undo(null, today, today.plusYears(2).plusDays(1))).andExpect(jsonPath("$.fields.returnDate").value(far));
            send(post(undo), me, undo(null, today, LocalDate.of(1949, 12, 31))).andExpect(jsonPath("$.fields.returnDate").value("Confira o ano informado."));

            mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$.lastContact").value(today.minusDays(9).toString()))
                    .andExpect(jsonPath("$.returnDate").isEmpty());
            assertThat(notes(kind, id)).isZero();

            // Only spaces count as empty; a date alone creates no note; the text is trimmed; the limits are accepted
            send(post(talks), me, "{'text':'   \\n ','returnDate':'" + today + "'}").andExpect(status().isOk())
                    .andExpect(jsonPath("$.conversation").isEmpty()).andExpect(jsonPath("$.contact.returnDate").value(today.toString()));
            send(post(talks), me, "{'returnDate':'" + today.plusYears(2) + "'}").andExpect(status().isOk())
                    .andExpect(jsonPath("$.conversation").isEmpty());
            assertThat(notes(kind, id)).isZero();
            send(post(talks), me, "{'text':'  Ligar no RH  '}").andExpect(jsonPath("$.conversation.text").value("Ligar no RH"))
                    .andExpect(jsonPath("$.contact.returnDate").isEmpty());
            send(post(talks), me, talk("ã".repeat(500), null)).andExpect(status().isOk());
        }
    }

    @Test
    void theAgreedReturnDrivesTheSchedule() throws Exception {
        Cookie me = signUp("retorno@teste.local");
        for (Kind kind : KINDS) {
            long id = create(me, kind, today.minusDays(9));
            String url = kind.url() + "/" + id, mine = "$.tasks[?(@.title=='" + kind.title() + "')]";
            LocalDate agreed = today.plusMonths(3); // later than the 2 months of the interval
            send(post(url + "/conversations"), me, talk("Antiga", null)).andExpect(status().isOk());
            send(post(url + "/conversations"), me, talk("Proposta em análise", agreed)).andExpect(status().isOk());

            schedule(me, today.plusMonths(2), today.plusMonths(2)).andExpect(jsonPath(mine, hasSize(0)));
            schedule(me, agreed, agreed).andExpect(jsonPath(mine, hasSize(1)))
                    .andExpect(jsonPath(mine + ".returnDate", contains(agreed.toString())))
                    .andExpect(jsonPath(mine + ".lastConversation.text", contains("Proposta em análise")))
                    .andExpect(jsonPath(mine + ".lastConversation.talkedOn", contains(today.toString())));
            // The month shows the return, never the text
            var month = schedule(me, agreed.minusDays(20), agreed.plusDays(20)).andExpect(jsonPath(mine + ".returnDate", contains(agreed.toString())))
                    .andExpect(jsonPath(mine + ".lastConversation", contains((Object) null)));
            assertThat(body(month)).doesNotContain("Proposta", "Antiga");
            // Repetitions are counted from the return and show neither
            LocalDate repetition = agreed.plusMonths(2);
            var later = schedule(me, repetition, repetition).andExpect(jsonPath(mine, hasSize(1)))
                    .andExpect(jsonPath(mine + ".returnDate", contains((Object) null)))
                    .andExpect(jsonPath(mine + ".lastConversation", contains((Object) null)));
            assertThat(body(later)).doesNotContain("Proposta");

            // Past return: late, with the original day, until "Falei hoje"
            setReturn(kind, id, today.minusDays(1));
            schedule(me, today, today).andExpect(jsonPath(mine, hasSize(1)))
                    .andExpect(jsonPath(mine + ".overdueSince", contains(today.minusDays(1).toString())))
                    .andExpect(jsonPath(mine + ".returnDate", contains(today.minusDays(1).toString())))
                    .andExpect(jsonPath(mine + ".lastConversation.text", contains("Proposta em análise")));
            send(post(url + "/conversations"), me, "{}").andExpect(status().isOk());
            schedule(me, today, today).andExpect(jsonPath(mine, hasSize(0)));

            // Without a return, the latest note shows on the next contact, but not on birthdays or repetitions
            LocalDate next = today.plusMonths(2);
            sql.sql("update " + kind.table() + " set birth_date = ? where id = ?")
                    .params("%02d/%02d".formatted(next.getDayOfMonth(), next.getMonthValue()), id).update();
            schedule(me, next, next).andExpect(jsonPath(mine, hasSize(kind.table().equals("person") ? 2 : 1))) // a company birthday is titled by who to greet
                    .andExpect(jsonPath("$.tasks[?(@.type=='FOLLOW_UP' && @.contactId==" + id + " && @.source=='" + kind.table().toUpperCase()
                            + "')].lastConversation.text", contains("Proposta em análise")))
                    .andExpect(jsonPath("$.tasks[?(@.type=='BIRTHDAY' && @.contactId==" + id + " && @.source=='" + kind.table().toUpperCase()
                            + "')].lastConversation", contains((Object) null)));
            send(delete(url), me, "{}").andExpect(status().isNoContent());
        }
    }

    @Test
    void listsAndOverdueFilterFollowTheReturn() throws Exception {
        Cookie me = signUp("listas@teste.local");
        for (Kind kind : KINDS) {
            long waiting = create(me, kind, today.minusMonths(8)), missed = create(me, kind, today);
            setReturn(kind, waiting, today.plusDays(5));
            setReturn(kind, missed, today.minusDays(1));
            mvc.perform(get(kind.url() + "?filter=OVERDUE").cookie(me)).andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.items[0].id").value(missed))
                    .andExpect(jsonPath("$.items[0].nextContact").value(today.minusDays(1).toString()));
            for (String filter : new String[] {"ALL", "LEADS"})
                mvc.perform(get(kind.url() + "?filter=" + filter).cookie(me)).andExpect(jsonPath("$.total").value(2));
            setReturn(kind, missed, today); // the day itself is not late
            mvc.perform(get(kind.url() + "?filter=OVERDUE").cookie(me)).andExpect(jsonPath("$.total").value(0));
            long client = create(me, kind, today);
            sql.sql("update " + kind.table() + " set status = 'CLIENT', plan_date = current_date - 30, return_date = ? where id = ?")
                    .params(today.plusYears(1), client).update();
            mvc.perform(get(kind.url() + "?filter=CLIENTS").cookie(me)).andExpect(jsonPath("$.total").value(1));
            mvc.perform(get(kind.url() + "?filter=ALL").cookie(me)).andExpect(jsonPath("$.total").value(3));
        }
    }

    @Test
    void conversationsArePagedNewestFirstAndDeletedOneByOne() throws Exception {
        Cookie me = signUp("conversas@teste.local");
        for (Kind kind : KINDS) {
            long id = create(me, kind, today);
            String talks = kind.url() + "/" + id + "/conversations";
            mvc.perform(get(talks).cookie(me)).andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.items", hasSize(0)));
            fill(kind, id, 21, today.minusDays(2));
            var created = send(post(talks), me, talk("Nova", today.plusDays(4))).andExpect(status().isOk());
            mvc.perform(get(talks).cookie(me)).andExpect(jsonPath("$.total").value(22)).andExpect(jsonPath("$.items", hasSize(20)))
                    .andExpect(jsonPath("$.items[0].text").value("Nova")).andExpect(jsonPath("$.items[1].text").value("nota 21"))
                    .andExpect(jsonPath("$.items[2].text").value("nota 20"));
            mvc.perform(get(talks + "?page=1").cookie(me)).andExpect(jsonPath("$.items[*].text", contains("nota 2", "nota 1")));
            mvc.perform(get(talks + "?page=9").cookie(me)).andExpect(jsonPath("$.items", hasSize(0))).andExpect(jsonPath("$.total").value(22));

            send(delete(talks + "/" + read(created, "$.conversation.id")), me, "{}").andExpect(status().isNoContent());
            send(delete(talks + "/" + read(created, "$.conversation.id")), me, "{}").andExpect(status().isNotFound());
            assertThat(notes(kind, id)).isEqualTo(21);
            mvc.perform(get(kind.url() + "/" + id).cookie(me)).andExpect(jsonPath("$.lastContact").value(today.toString()))
                    .andExpect(jsonPath("$.returnDate").value(today.plusDays(4).toString()));
        }
    }

    @Test
    void editingTheFormNeverChangesTheReturn() throws Exception {
        Cookie me = signUp("edicao@teste.local");
        for (Kind kind : KINDS) {
            long id = create(me, kind, today.minusDays(9));
            String url = kind.url() + "/" + id, agreed = today.plusDays(30).toString();
            send(post(url + "/conversations"), me, talk(null, today.plusDays(30))).andExpect(status().isOk());
            String edited = kind.form().replace("}", ",'notes':'nova','lastContact':'" + today.minusDays(3) + "','returnDate':null}");
            String base = kind.form().replace("}", ",'lastContact':'" + today + "'}");
            for (String sent : new String[] {edited.replaceFirst("}$", ",'base':" + base + "}"), edited, kind.form()})
                send(put(url), me, sent).andExpect(status().isOk()).andExpect(jsonPath("$.returnDate").value(agreed))
                        .andExpect(jsonPath("$.nextContact").value(agreed));
            // A conflict also tells the return
            String stale = kind.form().replace("}", ",'notes':'b','base':" + kind.form().replace("}", ",'notes':'a'}") + "}");
            send(put(url), me, kind.form().replace("}", ",'notes':'c'}")).andExpect(status().isOk());
            send(put(url), me, stale).andExpect(status().isConflict()).andExpect(jsonPath("$.current.returnDate").value(agreed));
            // The old route: another date keeps the return, today ends it
            send(put(url + "/last-contact"), me, "{'date':'" + today.minusDays(1) + "'}").andExpect(jsonPath("$.returnDate").value(agreed));
            send(put(url + "/last-contact"), me, "{'date':'" + today + "'}").andExpect(jsonPath("$.returnDate").isEmpty())
                    .andExpect(jsonPath("$.nextContact").value(today.plusMonths(2).toString()));
        }
    }

    @Test
    void nobodyReachesAnotherContactsConversations() throws Exception {
        Cookie ana = signUp("dona@teste.local"), rui = signUp("intruso@teste.local");
        for (Kind kind : KINDS) {
            long first = create(ana, kind, today), second = create(ana, kind, today.minusDays(9)), intruder = create(rui, kind, today);
            String note = read(send(post(kind.url() + "/" + first + "/conversations"), ana, talk("Segredo", today.plusDays(3))), "$.conversation.id");
            String stolen = kind.url() + "/" + first + "/conversations";
            send(post(stolen), rui, "{}").andExpect(status().isNotFound()).andExpect(content().string(""));
            send(post(stolen + "/undo"), rui, undo(note, today.minusDays(5), null)).andExpect(status().isNotFound()).andExpect(content().string(""));
            mvc.perform(get(stolen).cookie(rui)).andExpect(status().isNotFound()).andExpect(content().string(""));
            send(delete(stolen + "/" + note), rui, "{}").andExpect(status().isNotFound());
            // Own contact with a note of another one: of another broker (rui) or of another contact of the same broker (ana)
            for (Object[] c : new Object[][] {{rui, intruder}, {ana, second}}) {
                String own = kind.url() + "/" + c[1] + "/conversations";
                String before = body(mvc.perform(get(kind.url() + "/" + c[1]).cookie((Cookie) c[0])));
                send(delete(own + "/" + note), (Cookie) c[0], "{}").andExpect(status().isNotFound());
                send(post(own + "/undo"), (Cookie) c[0], undo(note, today.minusDays(5), today.plusDays(1))).andExpect(status().isNotFound());
                assertThat(body(mvc.perform(get(kind.url() + "/" + c[1]).cookie((Cookie) c[0])))).isEqualTo(before);
            }
            // Login and CSRF are required
            mvc.perform(get(stolen)).andExpect(status().isUnauthorized());
            mvc.perform(post(stolen).cookie(ana).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
            mvc.perform(delete(stolen + "/" + note).cookie(ana)).andExpect(status().isForbidden());

            mvc.perform(get(stolen).cookie(ana)).andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].text").value("Segredo"));
            mvc.perform(get(kind.url() + "/" + first).cookie(ana)).andExpect(jsonPath("$.returnDate").value(today.plusDays(3).toString()));
        }
        // The same id of a note cannot be used across kinds
        String person = sql.sql("select id from conversation where person_id is not null limit 1").query(String.class).single();
        long company = sql.sql("select c.id from company c join broker b on b.id = c.broker_id where b.email = 'dona@teste.local' limit 1").query(Long.class).single();
        send(delete("/api/companies/" + company + "/conversations/" + person), ana, "{}").andExpect(status().isNotFound());
    }

    @Test
    void theLimitHoldsWithSimultaneousRequests() throws Exception {
        Cookie me = signUp("limite@teste.local");
        String full = "Este cadastro já tem 500 anotações. Apague alguma na ficha para anotar mais.";
        for (Kind kind : KINDS) {
            long id = create(me, kind, today.minusDays(9));
            String talks = kind.url() + "/" + id + "/conversations";
            fill(kind, id, 499, today.minusDays(1));
            List<CompletableFuture<Integer>> responses = new ArrayList<>();
            transaction.executeWithoutResult(t -> { // holds the contact until both requests are waiting for it
                sql.sql("select id from " + kind.table() + " where id = ? for update").param(id).query(Long.class).single();
                for (int i = 0; i < 2; i++) {
                    var response = new CompletableFuture<Integer>();
                    responses.add(response);
                    Thread.startVirtualThread(() -> {
                        try {
                            response.complete(send(post(talks), me, talk("junto", null)).andReturn().getResponse().getStatus());
                        } catch (Throwable e) {
                            response.completeExceptionally(e);
                        }
                    });
                }
                waitUntilBlocked(2);
            });
            List<Integer> statuses = new ArrayList<>();
            for (var response : responses) statuses.add(response.get(20, TimeUnit.SECONDS));
            assertThat(statuses).containsExactlyInAnyOrder(200, 400);
            assertThat(notes(kind, id)).isEqualTo(500);

            sql.sql("update " + kind.table() + " set last_contact = ? where id = ?").params(today.minusDays(9), id).update();
            send(post(talks), me, talk("mais uma", today.plusDays(2))).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(full)).andExpect(jsonPath("$.fields.text").value(full));
            mvc.perform(get(kind.url() + "/" + id).cookie(me)).andExpect(jsonPath("$.lastContact").value(today.minusDays(9).toString()))
                    .andExpect(jsonPath("$.returnDate").isEmpty());
            send(post(talks), me, "{}").andExpect(status().isOk());
            send(post(talks), me, talk(" ", today.plusDays(2))).andExpect(status().isOk());
            assertThat(notes(kind, id)).isEqualTo(500);
        }
    }

    @Test
    void theTextStaysOutOfErrorsAndLogs(CapturedOutput log) throws Exception {
        Cookie me = signUp("sigilo@teste.local");
        for (Kind kind : KINDS) {
            long id = create(me, kind, today);
            String talks = kind.url() + "/" + id + "/conversations";
            String[] refused = {
                talk("texto-secreto " + "x".repeat(500), null),
                talk("texto-secreto", today.minusDays(1)),
                "{'text':'texto-secreto','returnDate':'texto-secreto'}",
                "{'text':texto-secreto}",
                "{'text':'texto-secreto\\u0000.'}"}; // refused by the database itself
            for (String sent : refused)
                assertThat(body(send(post(talks), me, sent).andExpect(status().isBadRequest()))).doesNotContain("texto-secreto");
            send(post(talks), me, talk("texto-secreto", null)).andExpect(status().isOk());
            schedule(me, today.plusMonths(2), today.plusMonths(2));
            assertThat(notes(kind, id)).isEqualTo(1);
        }
        assertThat(log.getAll()).doesNotContain("texto-secreto");
        assertThat(db.getLogs()).doesNotContain("texto-secreto");
    }

    @Test
    void deletingTheContactOrTheAccountErasesTheConversations() throws Exception {
        Cookie me = signUp("apaga@teste.local"), other = signUp("continua@teste.local");
        long broker = sql.sql("select id from broker where email = 'apaga@teste.local'").query(Long.class).single();
        for (Kind kind : KINDS) {
            long gone = create(me, kind, today), withAccount = create(me, kind, today), kept = create(other, kind, today);
            for (long id : new long[] {gone, withAccount}) send(post(kind.url() + "/" + id + "/conversations"), me, talk("a", null));
            send(post(kind.url() + "/" + kept + "/conversations"), other, talk("b", null));
            send(delete(kind.url() + "/" + gone), me, "{}").andExpect(status().isNoContent());
            assertThat(notes(kind, gone)).isZero();
            assertThat(notes(kind, withAccount)).isOne();
        }
        send(post("/api/auth/account/deletion"), me, "{'brokerId':" + broker + ",'password':'segredo-123'}").andExpect(status().isNoContent());
        assertThat(sql.sql("""
                select b.email from conversation c left join person p on p.id = c.person_id left join company o on o.id = c.company_id
                join broker b on b.id = coalesce(p.broker_id, o.broker_id) where b.email in ('apaga@teste.local', 'continua@teste.local')""")
                .query(String.class).list()).containsExactly("continua@teste.local", "continua@teste.local");
    }

    private Cookie signUp(String email) throws Exception {
        Cookie session = send(post("/api/auth/register"), null, "{'name':'Teste','email':'" + email + "','password':'segredo-123'}")
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
        send(put("/api/reminders"), session, "{'personMonths':2,'companyMonths':2}").andExpect(status().isOk());
        return session;
    }

    private long create(Cookie me, Kind kind, LocalDate lastContact) throws Exception {
        return Long.parseLong(read(send(post(kind.url()), me, kind.form().replace("}", ",'lastContact':'" + lastContact + "'}"))
                .andExpect(status().isCreated()), "$.id"));
    }

    private void setReturn(Kind kind, long id, LocalDate day) {
        sql.sql("update " + kind.table() + " set return_date = ? where id = ?").params(day, id).update();
    }

    private void fill(Kind kind, long id, int count, LocalDate day) {
        sql.sql("insert into conversation (" + kind.table() + "_id, talked_on, text) select ?, ?, 'nota ' || n from generate_series(1, ?) n")
                .params(id, day, count).update();
    }

    private int notes(Kind kind, long id) {
        return sql.sql("select count(*) from conversation where " + kind.table() + "_id = ?").param(id).query(Integer.class).single();
    }

    private void waitUntilBlocked(int requests) {
        long limit = System.nanoTime() + Duration.ofSeconds(20).toNanos();
        while (sql.sql("select count(*) from pg_locks where not granted").query(Integer.class).single() < requests) {
            assertThat(System.nanoTime()).as("the requests never waited").isLessThan(limit);
            Thread.onSpinWait();
        }
    }

    private static String talk(String text, LocalDate returnDate) {
        return "{'text':" + quoted(text) + ",'returnDate':" + quoted(returnDate) + "}";
    }

    private static String undo(String conversationId, LocalDate lastContact, LocalDate returnDate) {
        return "{'conversationId':" + conversationId + ",'lastContact':" + quoted(lastContact) + ",'returnDate':" + quoted(returnDate) + "}";
    }

    private static String quoted(Object value) { return value == null ? "null" : "'" + value + "'"; }

    private ResultActions send(MockHttpServletRequestBuilder req, Cookie session, String json) throws Exception {
        if (session != null) req.cookie(session);
        return mvc.perform(req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }

    private ResultActions schedule(Cookie session, LocalDate from, LocalDate to) throws Exception {
        return mvc.perform(get("/api/schedule").param("from", from.toString()).param("to", to.toString()).cookie(session)).andExpect(status().isOk());
    }

    private static String body(ResultActions r) throws Exception { return r.andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8); }

    private static String read(ResultActions r, String path) throws Exception { return JsonPath.read(body(r), path).toString(); }
}
