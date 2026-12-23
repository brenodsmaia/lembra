package br.com.crmcorretor;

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

/** Fala com o Tomcat como um navegador: cookies e CSRF de verdade. O MockMvc não passa por nada disso. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class ServidorRealTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer banco = new PostgreSQLContainer("postgres:17-alpine");

    @LocalServerPort
    int porta;

    private final CookieManager cookies = new CookieManager();

    @Test
    void arquivoGrandeRecebeAMensagemESemLoginERecusado() throws Exception {
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).cookieHandler(cookies).build()) {
            http.send(pedido("/api/acesso/eu").GET().build(), HttpResponse.BodyHandlers.discarding()); // recebe o cookie XSRF-TOKEN
            assertThat(enviarArquivo()).startsWith("HTTP/1.1 401");

            var conta = pedido("/api/acesso/cadastro").header("X-XSRF-TOKEN", csrf()).header("Content-Type", "application/json")
                    .POST(BodyPublishers.ofString("{\"nome\":\"T\",\"email\":\"real@teste.local\",\"senha\":\"segredo-123\"}")).build();
            assertThat(http.send(conta, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(201);

            assertThat(enviarArquivo()).startsWith("HTTP/1.1 400").contains("10 MB");
        }
    }

    /** Envia o arquivo todo antes de ler a resposta, como fazem os navegadores. O HttpClient do Java lê durante o envio e esconderia o corte. */
    private String enviarArquivo() throws Exception {
        String cabecalhos = "POST /api/importacao/planilha HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: multipart/form-data; boundary=x\r\n"
                + "X-XSRF-TOKEN: " + csrf() + "\r\nCookie: " + cookies.getCookieStore().getCookies().stream()
                        .map(c -> c.getName() + "=" + c.getValue()).collect(Collectors.joining("; "))
                + "\r\nContent-Length: 25000000\r\n\r\n";
        byte[] inicio = "--x\r\nContent-Disposition: form-data; name=\"arquivo\"; filename=\"a.xlsx\"\r\n\r\n".getBytes();
        try (var conexao = new Socket("localhost", porta)) {
            conexao.setSoTimeout(20_000);
            conexao.getOutputStream().write(cabecalhos.getBytes());
            conexao.getOutputStream().write(Arrays.copyOf(inicio, 25_000_000));
            return new String(conexao.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private HttpRequest.Builder pedido(String caminho) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + porta + caminho)).timeout(Duration.ofSeconds(20));
    }

    private String csrf() {
        return cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals("XSRF-TOKEN"))
                .map(HttpCookie::getValue).findFirst().orElseThrow();
    }
}
