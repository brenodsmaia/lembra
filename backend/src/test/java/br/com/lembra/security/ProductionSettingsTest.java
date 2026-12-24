package br.com.lembra.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** The real server with the settings used behind the HTTPS proxy. The test plays the proxy: it calls from a private address. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {"FORWARD_HEADERS=native", "SECURE_COOKIE=true"})
@Testcontainers
class ProductionSettingsTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @LocalServerPort
    int port;

    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void cookiesAreSecureAndTheBrowserIsToldToStayOnHttps() throws Exception {
        HttpResponse<String> r = signUp("https@teste.local", "203.0.113.1");
        assertThat(r.statusCode()).isEqualTo(201);
        assertThat(r.headers().allValues("Set-Cookie")).anyMatch(c -> c.startsWith("SESSION="))
                .allSatisfy(c -> assertThat(c).contains("Secure"));
        HttpResponse<String> first = http.send(request("/api/auth/options", "203.0.113.1").build(), BodyHandlers.ofString());
        assertThat(first.headers().firstValue("Set-Cookie").orElseThrow()).startsWith("XSRF-TOKEN=").contains("Secure");
        assertThat(first.headers().firstValue("Strict-Transport-Security").orElseThrow()).contains("max-age=31536000").doesNotContain("includeSubDomains", "preload");
    }

    /** What the visitor writes in the header ends up to the left of the address added by the proxy. */
    @Test
    void visitorCannotChooseTheAddressSeenByTheLimits() throws Exception {
        for (int i = 0; i < 20; i++)
            assertThat(signUp("forjado" + i + "@teste.local", "198.51.100." + i + ", 203.0.113.50").statusCode()).isEqualTo(201);
        assertThat(signUp("forjado@teste.local", "198.51.100.99, 203.0.113.50").statusCode()).isEqualTo(429);
        assertThat(signUp("outro@teste.local", "203.0.113.51").statusCode()).isEqualTo(201);
    }

    private HttpResponse<String> signUp(String email, String forwardedFor) throws Exception {
        return http.send(request("/api/auth/register", forwardedFor).header("Content-Type", "application/json")
                .header("Cookie", "XSRF-TOKEN=x").header("X-XSRF-TOKEN", "x")
                .POST(BodyPublishers.ofString("{\"name\":\"T\",\"email\":\"" + email + "\",\"password\":\"segredo-123\"}")).build(), BodyHandlers.ofString());
    }

    private HttpRequest.Builder request(String path, String forwardedFor) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("X-Forwarded-For", forwardedFor).header("X-Forwarded-Proto", "https");
    }
}
