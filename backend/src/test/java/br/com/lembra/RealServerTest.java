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
import java.util.Arrays;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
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

    private final CookieManager cookies = new CookieManager();

    @Test
    void largeFileGetsAMessageAndLoginIsRequired() throws Exception {
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build()) {
            http.send(request("/api/auth/me").GET().build(), HttpResponse.BodyHandlers.discarding()); // receives the XSRF-TOKEN cookie
            assertThat(sendFile()).startsWith("HTTP/1.1 401");

            var signUp = request("/api/auth/register").header("X-XSRF-TOKEN", csrf()).header("Content-Type", "application/json")
                    .POST(BodyPublishers.ofString("{\"name\":\"T\",\"email\":\"real@teste.local\",\"password\":\"segredo-123\"}")).build();
            assertThat(http.send(signUp, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(201);

            assertThat(sendFile()).startsWith("HTTP/1.1 400").contains("10 MB");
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
    private String sendFile() throws Exception {
        String headers = "POST /api/imports/spreadsheet HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: multipart/form-data; boundary=x\r\n"
                + "X-XSRF-TOKEN: " + csrf() + "\r\nCookie: " + cookies.getCookieStore().getCookies().stream()
                        .map(c -> c.getName() + "=" + c.getValue()).collect(Collectors.joining("; "))
                + "\r\nContent-Length: 14000000\r\n\r\n";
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
