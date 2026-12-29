package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.lembra.common.CalendarRules;
import br.com.lembra.people.PersonRepository;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Bad situations: simultaneous requests, malformed data and what ends up in the logs. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
class RobustnessTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    PersonRepository people;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    JdbcClient sql;

    @Test
    void concurrentLoginsRespectTheLimit() throws Exception {
        signUp("forca@teste.local");
        List<String> responses = concurrently(40, () -> body(post("/api/auth/login"), null, "{'email':'forca@teste.local','password':'errada'}"));
        assertThat(responses.stream().filter(r -> r.contains("incorretos"))).hasSizeLessThanOrEqualTo(10);
    }

    @Test
    void hugeLoginEmailIsRejectedBeforeReachingMemory() throws Exception {
        assertThat(body(post("/api/auth/login"), null, "{'email':'" + "a".repeat(5000) + "','password':'x'}")).contains("Use até 180");
    }

    @Test
    void personalDataAndPasswordsStayOutOfTheLogs(CapturedOutput log) throws Exception {
        signUp("sigiloso@teste.local");
        assertThat(body(post("/api/auth/register"), null, "{'name':'X','email':'sigiloso@teste.local','password':'segredo-123'}")).contains("Já existe");
        assertThat(body(post("/api/auth/login"), null, "{'email':'x@teste.local','password':unquotedPassword}")).contains("message");
        assertThat(db.getLogs()).doesNotContain("sigiloso@teste.local");
        // Error straight from the database: PostgreSQL returns the whole row in the message detail.
        try {
            sql.sql("insert into broker (name, email, password_hash) values ('X', 'sigiloso@teste.local', 'x')").update();
        } catch (RuntimeException e) {
            assertThat(e.getMessage()).contains("duplicate key").doesNotContain("sigiloso@teste.local)");
        }
        assertThat(log.getAll()).doesNotContain("sigiloso@teste.local").doesNotContain("unquotedPassword");
    }

    @Test
    void concurrentContactAndCongratulationsAreBothKept() throws Exception {
        Cookie me = signUp("simultaneo@teste.local");
        Long id = person(me);
        var other = new TransactionTemplate(transactions);
        other.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
        new TransactionTemplate(transactions).executeWithoutResult(a -> {
            var p = people.findById(id).orElseThrow();
            other.executeWithoutResult(b -> people.findById(id).orElseThrow().congratulate());
            p.logContact(CalendarRules.today().minusDays(5));
        });
        var p = people.findById(id).orElseThrow();
        assertThat(p.getLastContact()).isEqualTo(CalendarRules.today().minusDays(5));
        assertThat(p.getCongratulatedYear()).isEqualTo(CalendarRules.today().getYear());
    }

    @Test
    void simultaneousSavesOfDifferentFieldsAreBothKept() throws Exception {
        Cookie me = signUp("fichas@teste.local");
        for (String[] c : contactForms()) {
            String url = c[0] + "/" + ((Number) JsonPath.read(body(post(c[0]), me, c[1]), "$.id")).longValue();
            assertThat(saveTogether(me, c[0], url, withChange(c[1], "insurer", "Amil"), withChange(c[1], "notes", "Ligar no RH")))
                    .containsExactly(200, 200);
            mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$.insurer").value("Amil")).andExpect(jsonPath("$.notes").value("Ligar no RH"));
        }
    }

    /** Without the write lock both would read the old value and the second would silently erase the first. */
    @Test
    void simultaneousSavesOfTheSameFieldConflict() throws Exception {
        Cookie me = signUp("mesmocampo@teste.local");
        for (String[] c : contactForms()) {
            String url = c[0] + "/" + ((Number) JsonPath.read(body(post(c[0]), me, c[1]), "$.id")).longValue();
            assertThat(saveTogether(me, c[0], url, withChange(c[1], "notes", "A"), withChange(c[1], "notes", "B")))
                    .containsExactlyInAnyOrder(200, 409);
        }
    }

    @Test
    void conflictsStayOutOfTheLogs(CapturedOutput log) throws Exception {
        Cookie me = signUp("conflitolog@teste.local");
        for (String[] c : contactForms()) {
            String url = c[0] + "/" + ((Number) JsonPath.read(body(post(c[0]), me, c[1]), "$.id")).longValue();
            assertThat(statusCode(put(url), me, withChange(c[1], "notes", "anotacao-salva"))).isEqualTo(200);
            assertThat(statusCode(put(url), me, withChange(c[1], "notes", "anotacao-digitada"))).isEqualTo(409);
        }
        assertThat(log.getAll()).doesNotContain("anotacao-salva").doesNotContain("anotacao-digitada");
    }

    private static String[][] contactForms() {
        return new String[][] {{"/api/people", "{'name':'P','phone':'21900000001','status':'LEAD'}"},
                {"/api/companies", "{'tradeName':'E','cnpj':'11222333000181','status':'LEAD'}"}};
    }

    /** The form with one more field, sent with the original form as base. */
    private static String withChange(String form, String field, String value) {
        return form.replace("}", ",'" + field + "':'" + value + "','base':" + form + "}");
    }

    /** Holds the record until both saves are waiting for it, so they really run at the same time. */
    private List<Integer> saveTogether(Cookie me, String kind, String url, String first, String second) throws Exception {
        String table = kind.endsWith("people") ? "person" : "company";
        long id = Long.parseLong(url.substring(url.lastIndexOf('/') + 1));
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<Integer>> saves = new ArrayList<>();
            new TransactionTemplate(transactions).executeWithoutResult(a -> {
                sql.sql("select id from " + table + " where id = :id for update").param("id", id).query(Long.class).single();
                for (String json : new String[] {first, second})
                    saves.add(executor.submit(() -> statusCode(put(url), me, json)));
                waitForLocks(2);
            });
            return List.of(saves.get(0).get(10, TimeUnit.SECONDS), saves.get(1).get(10, TimeUnit.SECONDS));
        }
    }

    @Test
    void concurrentDeletesReturnNotFound() throws Exception {
        Cookie me = signUp("excluir@teste.local");
        Long id = person(me);
        CompletableFuture<Integer> second = new CompletableFuture<>();
        new TransactionTemplate(transactions).executeWithoutResult(a -> {
            sql.sql("delete from person where id = :id").param("id", id).update();
            Thread.startVirtualThread(() -> {
                try {
                    second.complete(statusCode(delete("/api/people/" + id), me, "{}"));
                } catch (Throwable e) {
                    second.completeExceptionally(e);
                }
            });
            waitForLock();
        });
        assertThat(second.get(10, TimeUnit.SECONDS)).isEqualTo(404);
    }

    @Test
    void firstIntervalSavedConcurrently() throws Exception {
        for (int i = 0; i < 5; i++) {
            Cookie me = signUp("periodo" + i + "@teste.local");
            assertThat(concurrently(8, () -> statusCode(put("/api/reminders"), me, "{'personMonths':4,'companyMonths':6}"))).containsOnly(200);
            mvc.perform(get("/api/reminders").cookie(me)).andExpect(jsonPath("$.personMonths").value(4));
        }
    }

    @Test
    void concurrentSampleRequestsDoNotDuplicate() throws Exception {
        Cookie me = signUp("exemplos@teste.local");
        concurrently(8, () -> statusCode(post("/api/samples"), me, "{}"));
        mvc.perform(get("/api/people").cookie(me)).andExpect(jsonPath("$.total").value(4));
    }

    @Test
    @Timeout(value = 20, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
    void absurdScheduleYearIsRejected() throws Exception {
        Cookie me = signUp("absurdo@teste.local");
        person(me);
        assertThat(statusCode(get("/api/schedule").param("from", "+99999999-01-01").param("to", "+99999999-01-31"), me, "")).isEqualTo(400);
        LocalDate farAway = CalendarRules.today().plusYears(20);
        assertThat(statusCode(get("/api/schedule").param("from", farAway.toString()).param("to", farAway.toString()), me, "")).isEqualTo(200);
    }

    @Test
    void nullCharacterIsNotAnInternalError() throws Exception {
        Cookie me = signUp("nulo@teste.local");
        assertThat(statusCode(post("/api/people"), me, "{'name':'A\\u0000B','phone':'21900000001','status':'LEAD'}")).isEqualTo(400);
        assertThat(statusCode(get("/api/people").param("search", "a\0b"), me, "")).isEqualTo(400);
    }

    private void waitForLock() { waitForLocks(1); }

    private void waitForLocks(int requests) {
        for (int i = 0; i < 200; i++) {
            if (sql.sql("select count(*) from pg_locks where not granted").query(Integer.class).single() >= requests) return;
            try { Thread.sleep(25); } catch (InterruptedException e) { throw new IllegalStateException(e); }
        }
        throw new AssertionError("The requests did not reach the database.");
    }

    private static <T> List<T> concurrently(int times, Callable<T> action) throws Exception {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<T> responses = new ArrayList<>();
            for (Future<T> f : executor.invokeAll(Collections.nCopies(times, action))) responses.add(f.get());
            return responses;
        }
    }

    private Cookie signUp(String email) throws Exception {
        return mvc.perform(request(post("/api/auth/register"), null, "{'name':'Teste','email':'" + email + "','password':'segredo-123'}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
    }

    private Long person(Cookie me) throws Exception {
        return ((Number) JsonPath.read(body(post("/api/people"), me, "{'name':'P','phone':'21900000001','status':'LEAD'}"), "$.id")).longValue();
    }

    private String body(MockHttpServletRequestBuilder req, Cookie session, String json) throws Exception {
        return mvc.perform(request(req, session, json)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private int statusCode(MockHttpServletRequestBuilder req, Cookie session, String json) throws Exception {
        return mvc.perform(request(req, session, json)).andReturn().getResponse().getStatus();
    }

    private static MockHttpServletRequestBuilder request(MockHttpServletRequestBuilder req, Cookie session, String json) {
        if (session != null) req.cookie(session);
        return (MockHttpServletRequestBuilder) req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"'));
    }
}
