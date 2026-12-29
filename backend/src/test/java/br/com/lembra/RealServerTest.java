package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Talks to Tomcat like a browser, with real cookies and CSRF. MockMvc skips all of that. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class RealServerTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @LocalServerPort
    int port;
    @Autowired
    JdbcClient sql;

    private final CookieManager cookies = new CookieManager();

    @Test
    void largeFileGetsAMessageAndLoginIsRequired() throws Exception {
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding()); // receives the XSRF-TOKEN cookie
            assertThat(sendFile("")).startsWith("HTTP/1.1 401");

            var signUp = request("/api/auth/register").header("X-XSRF-TOKEN", csrf()).header("Content-Type", "application/json")
                    .POST(BodyPublishers.ofString("{\"name\":\"T\",\"email\":\"real@teste.local\",\"password\":\"segredo-123\"}")).build();
            assertThat(http.send(signUp, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(201);

            assertThat(sendFile("")).startsWith("HTTP/1.1 400").contains("10 MB");
        }
    }

    /** The session is saved after the controller, in its own transaction: it must neither wait for the deletion nor bring the session back. */
    @Test
    void deletingTheAccountLogsOutEveryDevice() throws Exception {
        String account = "{\"name\":\"T\",\"email\":\"apagar@teste.local\",\"password\":\"segredo-123\"}";
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build();
             var noCookies = HttpClient.newHttpClient()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding());
            assertThat(postJson(http, "/api/auth/register", account)).isEqualTo(201);
            String computer = cookie("SESSION");
            cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals("SESSION")).toList()
                    .forEach(c -> cookies.getCookieStore().remove(null, c));
            assertThat(postJson(http, "/api/auth/login", account)).isEqualTo(200);
            String phone = cookie("SESSION");
            assertThat(phone).isNotEqualTo(computer);
            for (String session : new String[] {computer, phone}) assertThat(me(noCookies, session)).isEqualTo(200);

            String id = http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.ofString()).body().replaceAll(".*\"id\":(\\d+).*", "$1");
            assertThat(postJson(http, "/api/auth/account/deletion", "{\"brokerId\":" + id + ",\"password\":\"segredo-123\"}")).isEqualTo(204);
            assertThat(cookies.getCookieStore().getCookies()).noneMatch(c -> c.getName().equals("SESSION"));
            for (String session : new String[] {computer, phone}) assertThat(me(noCookies, session)).isEqualTo(401);

            assertThat(postJson(http, "/api/auth/register", account)).isEqualTo(201);
            assertThat(me(noCookies, cookie("SESSION"))).isEqualTo(200);
        }
    }

    /** The answer as Tomcat writes it: MockMvc cannot show that nothing follows the headers. */
    @Test
    void anotherAccountOnTheScreenGetsAnEmpty401() throws Exception {
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding());
            assertThat(postJson(http, "/api/auth/register", "{\"name\":\"T\",\"email\":\"conta@teste.local\",\"password\":\"segredo-123\"}")).isEqualTo(201);
            String id = http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.ofString()).body().replaceAll(".*\"id\":(\\d+).*", "$1");
            assertThat(postJson(http, "/api/people", "{\"name\":\"Cliente Sigiloso\",\"phone\":\"21900000001\",\"status\":\"LEAD\"}")).isEqualTo(201);

            for (String headers : new String[] {"X-Broker: 999999\r\n", "X-Broker:\r\n", "X-Broker: abc\r\n", "X-Broker: " + id + ", " + id + "\r\n",
                    "X-Broker: " + id + "\r\nX-Broker: 999999\r\n"})
                assertEmpty401(send("GET", "/api/people", headers));
            assertThat(send("GET", "/api/people", "X-Broker: " + id + "\r\n")).startsWith("HTTP/1.1 200").contains("Cliente Sigiloso");
            assertThat(send("GET", "/api/people", "")).startsWith("HTTP/1.1 200");
            // Without the CSRF token, and before the uploaded file is read (with the right account this file gets a 400)
            assertEmpty401(send("POST", "/api/samples", "X-Broker: 999999\r\nContent-Length: 0\r\n"));
            assertThat(sendFile("X-Broker: 999999\r\n")).startsWith("HTTP/1.1 401").contains("Content-Length: 0").doesNotContain("10 MB");

            // Other spellings of an address: whatever reaches a controller is checked, and the server rejects the rest
            for (String path : new String[] {"/%61pi/people", "/api/%70eople"}) {
                assertThat(send("GET", path, "X-Broker: " + id + "\r\n")).startsWith("HTTP/1.1 200").contains("Cliente Sigiloso");
                assertEmpty401(send("GET", path, "X-Broker: 999999\r\n"));
            }
            for (String path : new String[] {"/api/auth/%6De", "/api/auth/me/", "/api/people/"})
                assertEmpty401(send("GET", path, "X-Broker: 999999\r\n"));
            for (String path : new String[] {"//api/people", "/api//people", "/api;x/people", "/api/people;x", "/API/people",
                    "/api/auth/me;/../../people", "/api/auth/me/../../people", "/api/auth/me/%2e%2e/%2e%2e/people", "/api/auth%2F..%2Fpeople"})
                assertThat(send("GET", path, "X-Broker: 999999\r\n")).as(path).doesNotStartWith("HTTP/1.1 2").doesNotContain("Cliente Sigiloso");
        }
    }

    @Test
    void afterTheLimitTheSameBrowserGetsAnEmpty401AndCanLogInAgain() throws Exception {
        String account = "{\"name\":\"T\",\"email\":\"prazo@teste.local\",\"password\":\"segredo-123\"}";
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding());
            assertThat(postJson(http, "/api/auth/register", account)).isEqualTo(201);

            expire(cookie("SESSION"));
            String answer = send("GET", "/api/auth/me", "");
            assertEmpty401(answer);
            assertThat(answer).containsPattern("Set-Cookie: SESSION=;[^\r]*Max-Age=0;");

            // The browser drops the cookie when it reads that answer
            assertThat(http.send(request("/api/people").GET().build(), HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(401);
            assertThat(postJson(http, "/api/auth/login", account)).isEqualTo(200);
            assertThat(postJson(http, "/api/people", "{\"name\":\"Cliente\",\"phone\":\"21900000001\",\"status\":\"LEAD\"}")).isEqualTo(201);

            // Logging in with the expired cookie still in the browser: one answer, with the new cookie
            expire(cookie("SESSION"));
            String old = cookie("SESSION");
            assertThat(postJson(http, "/api/auth/login", account)).isEqualTo(200);
            assertThat(cookie("SESSION")).isNotEqualTo(old);
            assertThat(cookies.getCookieStore().getCookies()).filteredOn(c -> c.getName().equals("SESSION"))
                    .singleElement().satisfies(c -> assertThat(c.getMaxAge()).isBetween(604_700L, 604_800L));
            assertThat(send("GET", "/api/people", "")).startsWith("HTTP/1.1 200").contains("Cliente");

            // An uploaded file is refused before it is read (with a valid session this one gets a 400)
            expire(cookie("SESSION"));
            assertThat(sendFile("")).startsWith("HTTP/1.1 401").contains("Content-Length: 0\r\n").doesNotContain("10 MB");
        }
    }

    @Test
    void simultaneousRequestsWithAnExpiredSessionAllGet401() throws Exception {
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build();
             var noCookies = HttpClient.newHttpClient()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding());
            String account = "{\"name\":\"T\",\"email\":\"juntos@teste.local\",\"password\":\"segredo-123\"}";
            assertThat(postJson(http, "/api/auth/register", account)).isEqualTo(201);

            for (int round = 0; round < 10; round++) {
                assertThat(postJson(http, "/api/auth/login", account)).isEqualTo(200);
                String session = cookie("SESSION");
                expire(session);
                var requests = new ArrayList<CompletableFuture<HttpResponse<Void>>>();
                for (int i = 0; i < 20; i++)
                    requests.add(noCookies.sendAsync(request("/api/people").header("Cookie", "SESSION=" + session).GET().build(),
                            HttpResponse.BodyHandlers.discarding()));
                for (var answer : requests) assertThat(answer.get().statusCode()).isEqualTo(401);
                assertThat(sql.sql("select count(*) from spring_session where session_id = :id")
                        .param("id", storedId(session)).query(Integer.class).single()).isZero();
            }
        }
    }

    @Test
    void aMissingOrSomeoneElsesRecordIsAnEmpty404() throws Exception {
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding());
            assertThat(postJson(http, "/api/auth/register", "{\"name\":\"T\",\"email\":\"dona@teste.local\",\"password\":\"segredo-123\"}")).isEqualTo(201);
            var records = new ArrayList<String>();
            for (String[] kind : new String[][] {
                    {"/api/people", "{\"name\":\"Cliente\",\"phone\":\"21900000001\",\"status\":\"LEAD\"}"},
                    {"/api/companies", "{\"tradeName\":\"Empresa\",\"cnpj\":\"11222333000181\",\"status\":\"LEAD\"}"}}) {
                String url = kind[0] + "/" + postForBody(http, kind[0], kind[1]).replaceAll("^\\{\"id\":(\\d+).*", "$1");
                String note = postForBody(http, url + "/conversations", "{\"text\":\"Nota\"}")
                        .replaceAll(".*\"conversation\":\\{\"id\":(\\d+).*", "$1");
                records.add(url);
                assertEmpty404(send("GET", kind[0] + "/999999", ""));
                assertEmpty404(delete(url + "/conversations/999999"));
                assertEmpty404(put(url + "/conversations/999999", "{\"text\":\"Outra\",\"shown\":\"Nota\"}"));
                records.add(url + "/conversations/" + note);
            }

            cookies.getCookieStore().removeAll();
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding());
            assertThat(postJson(http, "/api/auth/register", "{\"name\":\"T\",\"email\":\"outra@teste.local\",\"password\":\"segredo-123\"}")).isEqualTo(201);
            for (String url : records) {
                if (!url.contains("/conversations")) assertEmpty404(send("GET", url, ""));
                assertEmpty404(delete(url));
                if (url.contains("/conversations")) assertEmpty404(put(url, "{\"text\":\"Outra\",\"shown\":\"Nota\"}"));
            }
        }
    }

    private String delete(String path) throws Exception {
        return send("DELETE", path, "X-XSRF-TOKEN: " + csrf() + "\r\nContent-Type: application/json\r\n");
    }

    /** The body goes after the blank line that ends the headers. */
    private String put(String path, String json) throws Exception {
        return send("PUT", path, "X-XSRF-TOKEN: " + csrf() + "\r\nContent-Type: application/json\r\nContent-Length: "
                + json.getBytes(StandardCharsets.UTF_8).length + "\r\n\r\n" + json);
    }

    private String postForBody(HttpClient http, String path, String json) throws Exception {
        var answer = http.send(request(path).header("X-XSRF-TOKEN", csrf()).header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString(json)).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(answer.statusCode()).isBetween(200, 201);
        return answer.body();
    }

    /** Moves only the creation date back 7 days, as if the login had happened then. */
    private void expire(String session) {
        assertThat(sql.sql("update spring_session set creation_time = :time where session_id = :id")
                .param("time", Instant.now().minus(Duration.ofDays(7)).toEpochMilli())
                .param("id", storedId(session)).update()).isEqualTo(1);
    }

    /** The cookie carries the id of the session in Base64. */
    private static String storedId(String session) {
        return new String(Base64.getDecoder().decode(session), StandardCharsets.UTF_8);
    }

    private static void assertEmpty404(String response) {
        assertThat(response).startsWith("HTTP/1.1 404").contains("Content-Length: 0\r\n").endsWith("\r\n\r\n");
        assertThat(response.indexOf("\r\n\r\n")).isEqualTo(response.length() - 4);
    }

    private static void assertEmpty401(String response) {
        assertThat(response).startsWith("HTTP/1.1 401").contains("Content-Length: 0\r\n").endsWith("\r\n\r\n");
        assertThat(response.indexOf("\r\n\r\n")).isEqualTo(response.length() - 4);
    }

    /** One request written by hand, with the cookies of the browser, and the whole response. */
    private String send(String method, String path, String headers) throws Exception {
        try (var connection = new Socket("localhost", port)) {
            connection.setSoTimeout(20_000);
            connection.getOutputStream().write((method + " " + path + " HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nCookie: " + cookieHeader()
                    + "\r\n" + headers + "\r\n").getBytes());
            return new String(connection.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private String cookieHeader() {
        return cookies.getCookieStore().getCookies().stream().map(c -> c.getName() + "=" + c.getValue()).collect(Collectors.joining("; "));
    }

    private int postJson(HttpClient http, String path, String json) throws Exception {
        return http.send(request(path).header("X-XSRF-TOKEN", csrf()).header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString(json)).build(), HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    private int me(HttpClient http, String session) throws Exception {
        return http.send(request("/api/auth/me").header("Cookie", "SESSION=" + session).GET().build(), HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    /**
     * Sends the whole file before reading the response, as browsers do. Java's HttpClient reads while sending and would hide the cut.
     * The size is over the 10 MB limit and under max-swallow-size (15 MB): above that the server hangs up without a readable message.
     */
    private String sendFile(String extraHeaders) throws Exception {
        String headers = "POST /api/imports/spreadsheet HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: multipart/form-data; boundary=x\r\n"
                + "X-XSRF-TOKEN: " + csrf() + "\r\nCookie: " + cookieHeader() + "\r\n" + extraHeaders + "Content-Length: 14000000\r\n\r\n";
        byte[] start = "--x\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.xlsx\"\r\n\r\n".getBytes();
        try (var connection = new Socket("localhost", port)) {
            connection.setSoTimeout(20_000);
            connection.getOutputStream().write(headers.getBytes());
            connection.getOutputStream().write(Arrays.copyOf(start, 14_000_000));
            return new String(connection.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).timeout(Duration.ofSeconds(20));
    }

    private String csrf() { return cookie("XSRF-TOKEN"); }

    private String cookie(String name) {
        return cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals(name))
                .map(HttpCookie::getValue).findFirst().orElseThrow();
    }
}
