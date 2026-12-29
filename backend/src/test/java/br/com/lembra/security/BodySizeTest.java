package br.com.lembra.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublisher;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Oversized bodies against the real Tomcat, with the local settings. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class BodySizeTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @LocalServerPort
    int port;

    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

    /** Without a declared size, only counting the bytes can stop it. */
    @Test
    void chunkedBodyIsCutWhileItIsRead() throws Exception {
        assertTooLarge(post("/api/auth/login", null, chunked(login(1_000_000))));
        assertTooLarge(post("/api/auth/register", null, chunked(login(1_000_000))));
        assertThat(post("/api/auth/login", null, chunked(login(5_000))).statusCode()).isEqualTo(400); // small ones still work
        String me = signUp("chunked@teste.local");
        assertTooLarge(post("/api/people", me, chunked("{\"name\":\"" + "a".repeat(1_000_000) + "\"}")));
        assertTooLarge(post("/api/auth/login", null, chunked("{\"password\":\"" + "a".repeat(1_000_000) + "\"}")));
        assertTooLarge(post("/api/imports", me, chunked("{\"rows\":[" + " ".repeat(5_000_000) + "]}")));
    }

    @Test
    void declaredSizeIsRefusedEvenWithoutLogin() throws Exception {
        for (String url : new String[] {"/api/auth/login", "/api/people", "/api/%69mports", "/api/imports/", "/nothing"})
            assertTooLarge(post(url, null, BodyPublishers.ofString("x".repeat(20_000))));
        assertTooLarge(post("/api/imports", null, BodyPublishers.ofString("x".repeat(5_000_000))));
    }

    /** 401 instead of the 403 of a missing CSRF token shows that the form, and the file in it, was not read. */
    @Test
    void filesFromStrangersAreNotStored() throws Exception {
        for (String url : new String[] {"/api/imports/photo", "/api/auth/login"}) {
            var r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + url)).header("Content-Type", "Multipart/form-data; boundary=x")
                    .POST(chunked("--x\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a\"\r\n\r\n" + "a".repeat(5_000_000) + "\r\n--x--\r\n")).build(), BodyHandlers.ofString());
            assertThat(r.statusCode()).as(url).isEqualTo(401);
        }
    }

    /** Browsers send everything before reading the answer; if the server hung up earlier, they would only show a connection error. */
    @Test
    void browserCanReadTheMessage() throws Exception {
        try (var connection = new Socket("localhost", port)) {
            connection.setSoTimeout(20_000);
            connection.getOutputStream().write(("POST /api/imports HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n"
                    + "Content-Type: application/json\r\nContent-Length: 14000000\r\n\r\n").getBytes());
            connection.getOutputStream().write(new byte[14_000_000]);
            assertThat(new String(connection.getInputStream().readAllBytes(), StandardCharsets.UTF_8)).startsWith("HTTP/1.1 413").contains("São dados demais");
        }
    }

    @Test
    void largestRealImportFits() throws Exception {
        String me = signUp("cheio@teste.local");
        String text = "ã".repeat(120), phone = "\"+55 (21) 90000-0001 ramal     \"";
        String row = ("{'type':'COMPANY','status':'CLIENT','name':'" + text + "','phone':P,'phone2':P,'cnpj':'11.222.333/0001-81','decisionMakerPhone':P,"
                + "'hrPhone':P,'contactPhone':P,'contactPerson':'" + text + "','birthDate':'01/01/1980','planDate':'01/01/2024','lastContact':'01/01/2024',"
                + "'insurer':'" + "ã".repeat(80) + "','plan':'" + text + "'}").replace('\'', '"').replace("P,", phone + ",");
        String full = "{\"rows\":[" + String.join(",", Collections.nCopies(2000, row)) + "]}";
        int size = full.getBytes(StandardCharsets.UTF_8).length;
        assertThat(size).isLessThan(BodySizeFilter.IMPORT_LIMIT * 3 / 4);
        assertThat(post("/api/imports/review", me, BodyPublishers.ofString(full)).statusCode()).isEqualTo(200);
    }

    /** An update sends every field twice: as typed and as loaded ("base"). "€" takes 3 bytes, the most per character here. */
    @Test
    void largestRealFormUpdatesFit() throws Exception {
        String me = signUp("fichacheia@teste.local");
        String text = "€".repeat(120), phone = "(21) 90000-0001 ramal         "; // 30 characters, the most accepted
        String shared = "'birthDate':'01/01/1980','status':'CLIENT','planDate':'2024-01-01','lastContact':'2024-01-01',"
                + "'insurer':'" + "€".repeat(80) + "','plan':'" + text + "','notes':'" + "€".repeat(1000) + "'";
        String[][] forms = {{"/api/people", "'name':'" + text + "','phone':'" + phone + "','phone2':'" + phone + "'," + shared},
                {"/api/companies", "'tradeName':'" + text + "','cnpj':'11.222.333/0001-81','decisionMakerPhone':'" + phone + "','hrPhone':'" + phone
                        + "','contactPhone':'" + phone + "','contactPerson':'" + text + "'," + shared}};
        for (String[] form : forms) {
            String created = post(form[0], me, BodyPublishers.ofString(("{" + form[1] + "}").replace('\'', '"'))).body();
            String update = ("{" + form[1] + ",'base':{" + form[1] + "}}").replace('\'', '"');
            assertThat(update.getBytes(StandardCharsets.UTF_8).length).as(form[0]).isBetween(8 * 1024, BodySizeFilter.DEFAULT_LIMIT * 3 / 4);
            var url = form[0] + "/" + created.replaceAll("^\\{\"id\":(\\d+).*", "$1");
            var r = http.send(request(url, me).PUT(BodyPublishers.ofString(update)).build(), BodyHandlers.ofString());
            assertThat(r.statusCode()).as(url).isEqualTo(200);
        }
    }

    /** Empty rows take 3 bytes in the JSON and much more in memory, so size alone does not protect. */
    @Test
    void millionsOfTinyRowsAreRefused() throws Exception {
        String me = signUp("vazias@teste.local");
        String rows = String.join(",", Collections.nCopies(1_000_000, "{}"));
        assertThat(post("/api/imports/review", me, BodyPublishers.ofString("{\"rows\":[" + rows + "]}")).body()).contains("Não entendi");
    }

    /** Locally there is no proxy, so an address written by the visitor is worth nothing. */
    @Test
    void inventedAddressIsIgnoredWithoutAProxy() throws Exception {
        for (int i = 0; i <= 10; i++) {
            var r = http.send(request("/api/auth/login", null).header("X-Forwarded-For", "198.51.100." + i).header("Forwarded", "for=198.51.100." + i)
                    .POST(BodyPublishers.ofString("{\"email\":\"forjado@teste.local\",\"password\":\"errada\"}")).build(), BodyHandlers.ofString());
            assertThat(r.statusCode()).isEqualTo(i < 10 ? 400 : 429);
        }
    }

    @Test
    void securityHeadersAndNothingButHealthInActuator() throws Exception {
        var r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/auth/options")).build(), BodyHandlers.ofString());
        assertThat(r.body()).isEqualTo("{\"inviteRequired\":false,\"emailEnabled\":false}");
        assertThat(r.headers().firstValue("Content-Security-Policy").orElseThrow())
                .contains("script-src 'self';", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'");
        assertThat(r.headers().firstValue("Referrer-Policy")).hasValue("same-origin");
        assertThat(r.headers().firstValue("Permissions-Policy").orElseThrow()).contains("geolocation=()");
        assertThat(r.headers().firstValue("Strict-Transport-Security")).isEmpty(); // plain HTTP here
        assertThat(r.headers().firstValue("Set-Cookie").orElseThrow()).startsWith("XSRF-TOKEN=").doesNotContain("Secure");
        for (String path : new String[] {"/actuator", "/actuator/env", "/actuator/metrics", "/actuator/heapdump"})
            assertThat(http.send(request(path, null).GET().build(), BodyHandlers.ofString()).statusCode()).as(path).isEqualTo(404);
        assertThat(http.send(request("/actuator/health", null).GET().build(), BodyHandlers.ofString()).body()).contains("UP").doesNotContain("components");
    }

    private static void assertTooLarge(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.uri().getPath()).isEqualTo(413);
        assertThat(r.body()).contains("\"message\":\"São dados demais").contains("\"fields\":{}");
    }

    private static String login(int size) { return "{\"email\":\"a@teste.local\",\"password\":\"x\",\"extra\":\"" + "a".repeat(size) + "\"}"; }

    private static BodyPublisher chunked(String body) {
        return BodyPublishers.ofInputStream(() -> new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    private String signUp(String email) throws Exception {
        var r = post("/api/auth/register", null, BodyPublishers.ofString("{\"name\":\"T\",\"email\":\"" + email + "\",\"password\":\"segredo-123\"}"));
        assertThat(r.statusCode()).isEqualTo(201);
        return r.headers().allValues("Set-Cookie").stream().filter(c -> c.startsWith("SESSION=")).findFirst().orElseThrow().split(";")[0];
    }

    private HttpResponse<String> post(String path, String session, BodyPublisher body) throws Exception {
        return http.send(request(path, session).POST(body).build(), BodyHandlers.ofString());
    }

    private HttpRequest.Builder request(String path, String session) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Content-Type", "application/json")
                .header("X-XSRF-TOKEN", "x").header("Cookie", "XSRF-TOKEN=x" + (session == null ? "" : "; " + session));
    }
}
