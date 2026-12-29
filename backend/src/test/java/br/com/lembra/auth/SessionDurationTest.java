package br.com.lembra.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** A login lasts 7 days, counted from the moment of logging in. RealServerTest repeats the main paths with real cookies. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class SessionDurationTest {
    private static final Duration LIMIT = Duration.ofDays(7);
    private static final Duration EXPIRED = LIMIT; // exactly 7 days is already over

    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;

    @Test
    void after7DaysEveryProtectedRouteAnswersAnEmpty401AndNothingIsSaved() throws Exception {
        Cookie first = enter("register", "prazo@teste.local");
        String person = "/api/people/" + JsonPath.read(send(json(post("/api/people"), person("Cliente Antigo")), first)
                .getContentAsString(), "$.id");
        String before = contacts();

        for (var request : List.<AbstractMockHttpServletRequestBuilder<?>>of(
                get("/api/auth/me"), get("/api/auth/account"), get("/api/people"), get(person), get("/api/reminders"),
                json(post("/api/people"), person("Cliente Novo")), json(put(person), person("Outro Nome")),
                delete(person), json(post(person + "/conversations"), "{'text':'Nota'}"), json(post("/api/samples"), "{}"))) {
            Cookie session = enter("login", "prazo@teste.local");
            assertThat(send(get("/api/auth/me"), session).getStatus()).isEqualTo(200); // used a moment ago
            age(session, EXPIRED);
            String route = request.buildRequest(null).getMethod() + " " + request.buildRequest(null).getRequestURI();
            MockHttpServletResponse res = send(request, session);
            assertThat(res.getStatus()).as(route).isEqualTo(401);
            assertThat(res.getContentAsByteArray()).as(route).isEmpty();
            assertThat(res.getCookie("SESSION").getMaxAge()).as(route).isZero();
            assertThat(rows(session)).as(route).isZero();
            assertThat(contacts()).as(route).isEqualTo(before);
        }
    }

    @Test
    void oneMinuteBeforeTheLimitEverythingWorksAndUseDoesNotExtendIt() throws Exception {
        Cookie session = enter("register", "quase@teste.local");
        age(session, LIMIT.minusMinutes(1));
        long created = created(session);

        assertThat(send(get("/api/auth/me"), session).getStatus()).isEqualTo(200);
        assertThat(send(json(post("/api/people"), person("Cliente")), session).getStatus()).isEqualTo(201);
        MockHttpServletResponse list = send(get("/api/people"), session);
        assertThat(list.getStatus()).isEqualTo(200);
        assertThat(list.getCookie("SESSION")).isNull(); // the browser keeps the deadline it already has
        assertThat(created(session)).isEqualTo(created);

        age(session, LIMIT);
        assertThat(send(get("/api/people"), session).getStatus()).isEqualTo(401);
    }

    @Test
    void endingAnExpiredSessionKeepsTheOtherSessionsOfTheAccount() throws Exception {
        Cookie computer = enter("register", "dois@teste.local");
        Cookie phone = enter("login", "dois@teste.local");
        age(computer, EXPIRED);

        assertThat(send(get("/api/people"), computer).getStatus()).isEqualTo(401);
        assertThat(rows(computer)).isZero();
        assertThat(sessionsOf("dois@teste.local")).isEqualTo(1);
        assertThat(send(get("/api/people"), phone).getStatus()).isEqualTo(200);
    }

    @Test
    void loggingInAgainStartsAnother7Days() throws Exception {
        String email = "denovo@teste.local";
        Cookie session = enter("register", email);
        for (Duration age : List.of(Duration.ofDays(6), Duration.ofDays(8))) {
            age(session, age);
            Instant start = Instant.now().minusSeconds(1);
            MockHttpServletResponse res = send(json(post("/api/auth/login"), account(email)), session);
            assertThat(res.getStatus()).isEqualTo(200);
            Cookie next = res.getCookie("SESSION");

            assertThat(next.getValue()).isNotEqualTo(session.getValue());
            assertThat(created(next)).isGreaterThan(start.toEpochMilli());
            assertThat(send(get("/api/auth/me"), session).getStatus()).isEqualTo(401);
            assertThat(send(get("/api/auth/me"), next).getStatus()).isEqualTo(200);
            assertThat(sessionsOf(email)).isEqualTo(1);
            session = next;
        }
    }

    @Test
    void signingUpOverAnExistingSessionStartsANewOne() throws Exception {
        int n = 0;
        for (Duration age : List.of(Duration.ofDays(6), Duration.ofDays(8))) {
            String old = "antes" + ++n + "@teste.local", created = "depois" + n + "@teste.local";
            Cookie session = enter("register", old);
            age(session, age);
            Instant start = Instant.now().minusSeconds(1);
            MockHttpServletResponse res = send(json(post("/api/auth/register"), account(created)), session);
            assertThat(res.getStatus()).isEqualTo(201);
            Cookie next = res.getCookie("SESSION");

            assertThat(next.getValue()).isNotEqualTo(session.getValue());
            assertThat(created(next)).isGreaterThan(start.toEpochMilli());
            assertThat(send(get("/api/auth/me"), session).getStatus()).isEqualTo(401);
            assertThat(send(get("/api/auth/me"), next).getStatus()).isEqualTo(200);
            assertThat(sessionsOf(old)).isZero();
            assertThat(sessionsOf(created)).isEqualTo(1);
        }
    }

    @Test
    void aWrongPasswordKeepsAValidSession() throws Exception {
        String email = "errada@teste.local";
        Cookie session = enter("register", email);
        age(session, Duration.ofDays(6));
        long created = created(session);

        MockHttpServletResponse res = send(json(post("/api/auth/login"), account(email).replace("segredo-123", "outra-senha")), session);
        assertThat(res.getStatus()).isEqualTo(400);
        assertThat(res.getCookie("SESSION")).isNull();
        assertThat(send(get("/api/auth/me"), session).getStatus()).isEqualTo(200);
        assertThat(created(session)).isEqualTo(created);
    }

    @Test
    void openRoutesAndLogoutWorkWithAnExpiredSession() throws Exception {
        String email = "aberta@teste.local";
        enter("register", email);
        record Call(AbstractMockHttpServletRequestBuilder<?> request, int status) {}

        for (Call call : List.of(
                new Call(get("/api/auth/options"), 200),
                new Call(json(post("/api/auth/login"), account(email)), 200),
                new Call(json(post("/api/auth/register"), account("outra@teste.local")), 201),
                new Call(json(post("/api/auth/password/forgot"), "{'email':'" + email + "'}"), 202),
                new Call(json(post("/api/auth/password/reset"), "{'token':'x','password':'segredo-123'}"), 400), // the link is refused
                new Call(json(post("/api/auth/logout"), "{}"), 204))) {
            Cookie session = enter("login", email);
            age(session, EXPIRED);
            MockHttpServletResponse res = send(call.request.header("X-Broker", "999999"), session);
            assertThat(res.getStatus()).as(call.request.buildRequest(null).getRequestURI()).isEqualTo(call.status);
            assertThat(rows(session)).isZero();
        }
    }

    @Test
    void anExpiredSessionIsAnsweredLikeNoLogin() throws Exception {
        Cookie session = enter("register", "anonimo@teste.local");
        String id = JsonPath.read(send(get("/api/auth/me"), session).getContentAsString(), "$.id").toString();

        for (String header : new String[] {id, "999999", "abc", ""}) {
            Cookie expired = enter("login", "anonimo@teste.local");
            age(expired, EXPIRED);
            MockHttpServletResponse res = send(get("/api/people").header("X-Broker", header), expired);
            assertThat(res.getStatus()).isEqualTo(401);
            assertThat(res.getContentAsByteArray()).isEmpty();
        }

        age(session, EXPIRED);
        // Without the CSRF token, a request that saves is refused as without a login
        assertThat(mvc.perform(post("/api/samples").cookie(session)).andReturn().getResponse().getStatus()).isEqualTo(403);
        assertThat(rows(session)).isZero();

        Cookie other = enter("login", "anonimo@teste.local");
        age(other, EXPIRED);
        MockHttpServletResponse file = send(multipart("/api/imports/spreadsheet")
                .file(new MockMultipartFile("file", "a.csv", "text/csv", "Nome;Telefone\n".getBytes(StandardCharsets.UTF_8))), other);
        assertThat(file.getStatus()).isEqualTo(401);
        assertThat(file.getContentAsByteArray()).isEmpty();
    }

    private Cookie enter(String path, String email) throws Exception {
        var res = mvc.perform(json(post("/api/auth/" + path), account(email)).with(csrf())).andReturn().getResponse();
        assertThat(res.getStatus()).isBetween(200, 201);
        return res.getCookie("SESSION");
    }

    private MockHttpServletResponse send(AbstractMockHttpServletRequestBuilder<?> request, Cookie session) throws Exception {
        return mvc.perform(request.cookie(session).with(csrf())).andReturn().getResponse();
    }

    private static AbstractMockHttpServletRequestBuilder<?> json(AbstractMockHttpServletRequestBuilder<?> request, String json) {
        return request.contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"'));
    }

    private static String account(String email) {
        return "{'name':'Teste','email':'" + email + "','password':'segredo-123'}";
    }

    private static String person(String name) {
        return "{'name':'" + name + "','phone':'21900000001','status':'LEAD'}";
    }

    /** Moves only the creation date back, as if the login had happened that long ago. */
    private void age(Cookie session, Duration age) {
        assertThat(sql.sql("update spring_session set creation_time = :time where session_id = :id")
                .param("time", Instant.now().minus(age).toEpochMilli()).param("id", sessionId(session)).update()).isEqualTo(1);
    }

    private long created(Cookie session) {
        return sql.sql("select creation_time from spring_session where session_id = :id").param("id", sessionId(session))
                .query(Long.class).single();
    }

    private int rows(Cookie session) {
        return sql.sql("select count(*) from spring_session where session_id = :id").param("id", sessionId(session))
                .query(Integer.class).single();
    }

    private int sessionsOf(String email) {
        return sql.sql("select count(*) from spring_session s join broker b on s.principal_name = b.id::text where b.email = :email")
                .param("email", email).query(Integer.class).single();
    }

    private static String sessionId(Cookie session) {
        return new String(Base64.getDecoder().decode(session.getValue()), StandardCharsets.UTF_8);
    }

    private String contacts() {
        return sql.sql("select coalesce(string_agg(t::text, ';' order by t::text), '') from person t").query(String.class).single()
                + sql.sql("select coalesce(string_agg(t::text, ';' order by t::text), '') from conversation t").query(String.class).single();
    }
}
