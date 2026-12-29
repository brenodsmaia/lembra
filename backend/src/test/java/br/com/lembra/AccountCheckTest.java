package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import br.com.lembra.common.CalendarRules;
import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.TreeSet;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** The X-Broker header: which account the screen that sends a request is showing. See SecurityConfig. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class AccountCheckTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    /** Stands in for the photo reading service, so that reading a photo is a valid request. */
    static HttpServer ai;

    @DynamicPropertySource
    static void fakeAi(DynamicPropertyRegistry p) throws Exception {
        ai = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        ai.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            byte[] r = """
                    {"id":"msg_1","type":"message","role":"assistant","model":"claude-opus-5-6","stop_sequence":null,"stop_reason":"end_turn",\
                    "usage":{"input_tokens":1,"output_tokens":1},"content":[{"type":"text","citations":null,"text":"{\\"cards\\":[]}"}]}"""
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("content-type", "application/json");
            exchange.sendResponseHeaders(200, r.length);
            exchange.getResponseBody().write(r);
            exchange.close();
        });
        ai.start();
        p.add("lembra.photo.api-key", () -> "test-key");
        p.add("lembra.photo.url", () -> "http://127.0.0.1:" + ai.getAddress().getPort());
    }

    @AfterAll
    static void stopAi() { ai.stop(0); }

    private static final List<String> ANY_ACCOUNT = List.of("/api/auth/me", "/api/auth/login", "/api/auth/logout",
            "/api/auth/register", "/api/auth/options", "/api/auth/password/forgot", "/api/auth/password/reset");

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping routes;

    private final LocalDate today = CalendarRules.today();

    private record Account(Cookie session, String id, String email) {}

    /** A new route is checked without anyone remembering to: this goes through all of them. */
    @Test
    void everyRouteRefusesAnotherAccountExceptTheExceptions() throws Exception {
        Account a = signUp("routes-a@teste.local"), b = signUp("routes-b@teste.local");
        var checked = new TreeSet<String>();
        var answered = new ArrayList<String>();
        for (var mapping : routes.getHandlerMethods().keySet()) {
            for (String pattern : mapping.getPatternValues()) {
                if (!pattern.startsWith("/api/") || ANY_ACCOUNT.contains(pattern)) continue;
                var methods = mapping.getMethodsCondition().getMethods();
                for (RequestMethod method : methods.isEmpty() ? List.of(RequestMethod.GET) : methods) {
                    String route = method + " " + pattern;
                    var req = request(HttpMethod.valueOf(method.name()), pattern.replaceAll("\\{[^}]+}", "1"));
                    checked.add(route);
                    try {
                        MockHttpServletResponse res = perform(req.contentType(MediaType.APPLICATION_JSON).content("{}"), b, a.id);
                        if (res.getStatus() != 401 || res.getContentAsByteArray().length > 0) answered.add(route + " -> " + res.getStatus());
                    } catch (ServletException e) { // the request reached the controller
                        answered.add(route + " -> " + e.getCause().getClass().getSimpleName());
                    }
                }
            }
        }
        assertThat(checked).contains("GET /api/people", "DELETE /api/companies/{id}/conversations/{conversationId}",
                "POST /api/imports/photo", "POST /api/samples", "GET /api/schedule", "POST /api/auth/email/confirm",
                "POST /api/auth/email/confirmation", "GET /api/auth/account", "POST /api/auth/account/deletion");
        assertThat(answered).isEmpty();
    }

    /** Every request here is valid for the account in the session (B): the second half proves it. */
    @Test
    void nothingIsReadOrChangedForAScreenOfAnotherAccount() throws Exception {
        Account a = signUp("nothing-a@teste.local"), b = signUp("nothing-b@teste.local"), empty = signUp("nothing-c@teste.local");
        record Call(Account account, Supplier<AbstractMockHttpServletRequestBuilder<?>> request) {}
        var calls = new ArrayList<Call>();

        for (String[] kind : new String[][] {
                {"/api/people", "{'name':'Cliente de B','phone':'21900000001','status':'LEAD'}"},
                {"/api/companies", "{'tradeName':'Empresa de B','cnpj':'11222333000181','status':'LEAD'}"}}) {
            String list = kind[0], form = kind[1];
            String url = list + "/" + read(perform(json(post(list), form), b, null), "$.id");
            String talk = read(perform(json(post(url + "/conversations"), "{'text':'Nota de B'}"), b, null), "$.conversation.id");
            for (Supplier<AbstractMockHttpServletRequestBuilder<?>> r : List.<Supplier<AbstractMockHttpServletRequestBuilder<?>>>of(
                    () -> get(list), () -> get(list).param("search", "de b"), () -> get(url), () -> get(url + "/conversations"),
                    () -> json(post(list), form.replace("11222333000181", "11444777000161")),
                    () -> json(put(url), form.replace("de B", "trocado")),
                    () -> json(put(url + "/last-contact"), "{'date':'" + today.minusDays(5) + "'}"),
                    () -> json(post(url + "/conversations"), "{'text':'Outra'}"),
                    () -> json(post(url + "/conversations/undo"), "{'lastContact':'" + today.minusDays(9) + "'}"),
                    () -> json(put(url + "/congratulations"), "{}"), () -> json(delete(url + "/congratulations"), "{}"),
                    () -> json(put(url + "/conversations/" + talk), "{'text':'Nota corrigida','shown':'Nota de B'}"),
                    () -> json(delete(url + "/conversations/" + talk), "{}"),
                    () -> json(put(url + "/return"), "{'returnDate':'" + today.plusDays(3) + "','shown':null}"),
                    () -> json(post(url + "/return/undo"), "{'returnDate':null,'shown':'" + today.plusDays(3) + "'}"),
                    () -> json(delete(url), "{}")))
                calls.add(new Call(b, r));
        }

        String rows = "{'rows':[{'type':'PERSON','name':'Importada','phone':'21900000009','status':'LEAD'}]}";
        byte[] csv = "Nome;Telefone\nImportada;21900000008\n".getBytes(StandardCharsets.UTF_8);
        for (Supplier<AbstractMockHttpServletRequestBuilder<?>> r : List.<Supplier<AbstractMockHttpServletRequestBuilder<?>>>of(
                () -> get("/api/schedule").param("from", today.toString()).param("to", today.toString()),
                () -> get("/api/reminders"), () -> json(put("/api/reminders"), "{'personMonths':7,'companyMonths':8}"),
                () -> get("/api/imports"), () -> get("/api/imports/template"),
                () -> multipart("/api/imports/spreadsheet").file(new MockMultipartFile("file", "a.csv", "text/csv", csv)),
                () -> multipart("/api/imports/photo").file(new MockMultipartFile("file", "a.jpg", "image/jpeg", new byte[] {-1, -40, -1, -32, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0})),
                () -> json(post("/api/imports/review"), rows), () -> json(post("/api/imports"), rows)))
            calls.add(new Call(b, r));
        calls.add(new Call(empty, () -> json(post("/api/samples"), "{}")));

        sql.sql("insert into account_token (hash, broker_id, purpose, expires_at) values (:hash, :id, 'EMAIL', now() + interval '1 day')")
                .param("hash", HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest("segredo".getBytes(StandardCharsets.UTF_8))))
                .param("id", Long.valueOf(b.id)).update();
        calls.add(new Call(b, () -> get("/api/auth/account")));
        calls.add(new Call(b, () -> json(post("/api/auth/email/confirmation"), "{'brokerId':" + b.id + "}")));
        calls.add(new Call(b, () -> json(post("/api/auth/email/confirm"), "{'token':'segredo'}")));
        // With B's own id and password, so only the header can refuse it
        calls.add(new Call(b, () -> json(post("/api/auth/account/deletion"), "{'brokerId':" + b.id + ",'password':'segredo-123'}")));

        String before = data();
        for (Call call : calls) {
            var req = call.request.get();
            MockHttpServletResponse res = perform(req, call.account, a.id);
            String route = req.buildRequest(null).getMethod() + " " + req.buildRequest(null).getRequestURI();
            assertThat(res.getStatus()).as(route).isEqualTo(401);
            assertThat(res.getContentAsByteArray()).as(route).isEmpty();
            assertThat(data()).as(route).isEqualTo(before);
        }
        for (Call call : calls) {
            var req = call.request.get();
            int status = perform(req, call.account, call.account.id).getStatus();
            assertThat(status).as(req.buildRequest(null).getMethod() + " " + req.buildRequest(null).getRequestURI()).isBetween(200, 299);
        }
        assertThat(data()).isNotEqualTo(before);
    }

    @Test
    void onlyTheExactIdOfTheSessionIsAccepted() throws Exception {
        Account a = signUp("header-a@teste.local"), b = signUp("header-b@teste.local");
        assertThat(perform(get("/api/people"), b, b.id).getStatus()).isEqualTo(200);
        assertThat(perform(get("/api/people"), b, null).getStatus()).isEqualTo(200);
        assertThat(perform(get("/api/imports/template"), b, null).getStatus()).isEqualTo(200); // the "Baixar modelo" link
        assertThat(perform(get("/api/people").header("x-broker", b.id), b, null).getStatus()).isEqualTo(200);
        for (String wrong : new String[] {a.id, "", "abc", "0" + b.id, "+" + b.id, b.id + ".0", " " + b.id, b.id + "," + b.id, "null"}) {
            MockHttpServletResponse res = perform(get("/api/people"), b, wrong);
            assertThat(res.getStatus()).as("'" + wrong + "'").isEqualTo(401);
            assertThat(res.getContentAsByteArray()).isEmpty();
        }
        // Sent twice, every value has to be the account's
        for (String[] values : new String[][] {{a.id, b.id}, {b.id, a.id}, {b.id, ""}})
            assertThat(perform(get("/api/people").header("X-Broker", (Object[]) values), b, null).getStatus()).isEqualTo(401);
        // HEAD and OPTIONS are checked as well, and so is a request without the CSRF token
        assertThat(mvc.perform(request(HttpMethod.HEAD, "/api/people").cookie(b.session).header("X-Broker", a.id))
                .andReturn().getResponse().getStatus()).isEqualTo(401);
        assertThat(mvc.perform(request(HttpMethod.OPTIONS, "/api/people").cookie(b.session).header("X-Broker", a.id))
                .andReturn().getResponse().getStatus()).isEqualTo(401);
        assertThat(mvc.perform(post("/api/samples").cookie(b.session).header("X-Broker", a.id))
                .andReturn().getResponse().getStatus()).isEqualTo(401);
        assertThat(mvc.perform(post("/api/samples").cookie(b.session)).andReturn().getResponse().getStatus()).isEqualTo(403);
    }

    @Test
    void theExceptionsIgnoreTheHeader() throws Exception {
        Account a = signUp("except-a@teste.local"), b = signUp("except-b@teste.local");
        for (String wrong : new String[] {a.id, "", "abc"}) {
            MockHttpServletResponse me = perform(get("/api/auth/me"), b, wrong);
            assertThat(me.getStatus()).isEqualTo(200);
            assertThat(read(me, "$.id")).isEqualTo(b.id); // the header never chooses the account
            assertThat(perform(get("/api/auth/options"), b, wrong).getStatus()).isEqualTo(200);
        }
        String login = "{'email':'except-b@teste.local','password':'segredo-123'}";
        assertThat(perform(json(post("/api/auth/password/forgot"), login), b, a.id).getStatus()).isEqualTo(202);
        MockHttpServletResponse reset = perform(json(post("/api/auth/password/reset"), "{'token':'x','password':'segredo-123'}"), b, a.id);
        assertThat(reset.getStatus()).isEqualTo(400); // the link is refused, by the controller
        assertThat(perform(json(post("/api/auth/register"), "{'name':'N','email':'except-n@teste.local','password':'segredo-123'}"), b, a.id)
                .getStatus()).isEqualTo(201);
        // The session is now the new account's, and login changes it back
        Account n = new Account(b.session, "0", "except-n@teste.local");
        MockHttpServletResponse again = perform(json(post("/api/auth/login"), login), signUp("except-d@teste.local"), a.id);
        assertThat(again.getStatus()).isEqualTo(200);
        Account other = signUp("except-e@teste.local");
        assertThat(perform(json(post("/api/auth/logout"), "{}"), other, n.id).getStatus()).isEqualTo(204);
        assertThat(perform(get("/api/auth/me"), other, null).getStatus()).isEqualTo(401);
    }

    /** Only the addresses as written are exceptions. */
    @Test
    void anotherSpellingOfAnExceptionIsChecked() throws Exception {
        Account a = signUp("spelling-a@teste.local"), b = signUp("spelling-b@teste.local");
        for (String path : new String[] {"/api/auth/me/", "/api/auth/ME", "/api/auth/%6De", "/api/auth/logout/", "/api/auth/password",
                "/api/auth/password/x", "/api/auth/login2", "/%61pi/people", "/api/people/", "/api"}) {
            MockHttpServletResponse res = perform(get(URI.create(path)), b, a.id);
            assertThat(res.getStatus()).as(path).isEqualTo(401);
            assertThat(res.getContentAsByteArray()).as(path).isEmpty();
        }
    }

    @Test
    void withoutASessionTheHeaderChangesNothing() throws Exception {
        Account b = signUp("anonymous-b@teste.local");
        perform(json(post("/api/auth/logout"), "{}"), b, null);
        Cookie unknown = new Cookie("SESSION", "bm8tc3VjaC1zZXNzaW9u");
        for (Cookie session : new Cookie[] {null, b.session, unknown}) {
            for (String header : new String[] {b.id, "abc", ""}) {
                var people = get("/api/people").header("X-Broker", header);
                var options = get("/api/auth/options").header("X-Broker", header);
                var write = post("/api/samples").header("X-Broker", header); // no CSRF token: refused as today
                if (session != null) for (var r : List.of(people, options, write)) r.cookie(session);
                assertThat(mvc.perform(people).andReturn().getResponse().getStatus()).isEqualTo(401);
                assertThat(mvc.perform(options).andReturn().getResponse().getStatus()).isEqualTo(200);
                assertThat(mvc.perform(write).andReturn().getResponse().getStatus()).isEqualTo(403);
            }
        }
    }

    private Account signUp(String email) throws Exception {
        var res = mvc.perform(json(post("/api/auth/register"), "{'name':'Teste','email':'" + email + "','password':'segredo-123'}").with(csrf()))
                .andReturn().getResponse();
        assertThat(res.getStatus()).isEqualTo(201);
        return new Account(res.getCookie("SESSION"), read(res, "$.id"), email);
    }

    /** With the session and CSRF token of the account and, unless null, X-Broker. */
    private MockHttpServletResponse perform(AbstractMockHttpServletRequestBuilder<?> req, Account account, String header) throws Exception {
        if (header != null) req.header("X-Broker", header);
        req.cookie(account.session).with(csrf());
        return mvc.perform(req).andReturn().getResponse();
    }

    private static AbstractMockHttpServletRequestBuilder<?> json(AbstractMockHttpServletRequestBuilder<?> req, String json) {
        return req.contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"'));
    }

    private static String read(MockHttpServletResponse res, String path) throws Exception {
        return JsonPath.read(res.getContentAsString(), path).toString();
    }

    /** Everything stored about every account. */
    private String data() {
        var all = new StringBuilder();
        for (String table : List.of("broker", "person", "company", "conversation", "reminder_settings", "photo_reading", "account_token"))
            all.append(table).append(sql.sql("select coalesce(string_agg(t::text, ';' order by t::text), '') from " + table + " t")
                    .query(String.class).single()).append('\n');
        return all.toString();
    }
}
