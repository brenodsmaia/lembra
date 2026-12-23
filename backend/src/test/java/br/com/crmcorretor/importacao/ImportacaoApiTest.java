package br.com.crmcorretor.importacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.http.Cookie;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** A API da Anthropic é simulada aqui: nenhum teste envia foto para fora nem gera custo. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ImportacaoApiTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer banco = new PostgreSQLContainer("postgres:17-alpine");

    static HttpServer ia;
    static volatile String pedido;
    static volatile String fim = "end_turn";
    static volatile int codigo = 200;

    @DynamicPropertySource
    static void simularIa(DynamicPropertyRegistry p) throws Exception {
        ia = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        ia.createContext("/", troca -> {
            pedido = new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String fichas = """
                    {"fichas":[{"nome":"Dona Célia","nomeFantasia":"","cnpj":"","telefone":"21 90000-0009","telefone2":"","telefoneDecisor":"",\
                    "telefoneRh":"","responsavel":"","nascimento":"7/9","situacao":"cliente","operadora":"Porto Saúde","plano":"Prata","dataPlano":"","ultimoContato":"","duvida":"Data do plano borrada"}]}""";
            byte[] r = ("{\"id\":\"msg_1\",\"type\":\"message\",\"role\":\"assistant\",\"model\":\"claude-opus-5-6\",\"stop_sequence\":null,\"stop_reason\":\""
                    + fim + "\",\"usage\":{\"input_tokens\":1,\"output_tokens\":1},\"content\":[{\"type\":\"text\",\"citations\":null,\"text\":\""
                    + fichas.replace("\"", "\\\"") + "\"}]}").getBytes(StandardCharsets.UTF_8);
            troca.getResponseHeaders().add("content-type", "application/json");
            troca.sendResponseHeaders(codigo, r.length);
            troca.getResponseBody().write(r);
            troca.close();
        });
        ia.start();
        p.add("crm.foto.chave", () -> "chave-de-teste");
        p.add("crm.foto.url", () -> "http://127.0.0.1:" + ia.getAddress().getPort());
        p.add("crm.foto.limite-por-dia", () -> 3);
    }

    @AfterAll
    static void desligar() { ia.stop(0); }

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;

    @Test
    void confereGravaTudoOuNadaEAvisaRepetidos() throws Exception {
        Cookie eu = conta("importa@teste.local");
        String boa = linha("PESSOA", "Ana", "21900000001", "", ""), semTelefone = linha("PESSOA", "Bia", "", "", ""),
                dataRuim = linha("PESSOA", "Caio", "21900000003", "", "31/02/2024"), empresa = linha("EMPRESA", "Loja", "", "11222333000181", "10/01/2025");
        enviar("", eu, boa, semTelefone).andExpect(jsonPath("$.gravadas").value(0)).andExpect(jsonPath("$.conferencias[1].erros.telefone").exists());
        mvc.perform(get("/api/pessoas").cookie(eu)).andExpect(jsonPath("$.total").value(0));
        enviar("/conferir", eu, boa, boa, dataRuim, linha("EMPRESA", "", "", "1", ""))
                .andExpect(jsonPath("$.conferencias[0].repetida").isEmpty())
                .andExpect(jsonPath("$.conferencias[1].repetida").value("Repetido nesta lista"))
                .andExpect(jsonPath("$.conferencias[2].erros.dataPlano").exists())
                .andExpect(jsonPath("$.conferencias[3].erros.nome").exists()).andExpect(jsonPath("$.conferencias[3].erros.cnpj").exists());
        enviar("", eu, boa, empresa).andExpect(jsonPath("$.gravadas").value(2));
        enviar("/conferir", eu, boa, empresa).andExpect(jsonPath("$.conferencias[0].repetida").value("Já está cadastrado"))
                .andExpect(jsonPath("$.conferencias[1].repetida").value("Já está cadastrado"));
        mvc.perform(get("/api/empresas").cookie(eu)).andExpect(jsonPath("$.itens[0].ultimoContato").value("2025-01-10"));
        enviar("/conferir", conta("outro@teste.local"), boa).andExpect(jsonPath("$.conferencias[0].repetida").isEmpty());
    }

    @Test
    void doisMilCadastrosDeUmaVez() throws Exception {
        Cookie eu = conta("muitos@teste.local");
        String[] linhas = IntStream.range(0, 2000).mapToObj(i -> linha("PESSOA", "P" + i, "219%08d".formatted(i), "", "")).toArray(String[]::new);
        long inicio = System.nanoTime();
        enviar("", eu, linhas).andExpect(jsonPath("$.gravadas").value(2000));
        assertThat((System.nanoTime() - inicio) / 1e9).isLessThan(10);
    }

    @Test
    void fotoViraListaParaConferirComLimiteDiario() throws Exception {
        Cookie eu = conta("foto@teste.local");
        mvc.perform(get("/api/importacao").cookie(eu)).andExpect(jsonPath("$.fotoLigada").value(true));
        foto(eu, "isto não é uma foto".getBytes()).andExpect(status().isBadRequest());
        byte[] jpg = new byte[20];
        jpg[0] = (byte) 0xFF;
        jpg[1] = (byte) 0xD8;
        foto(eu, jpg).andExpect(status().isOk()).andExpect(jsonPath("$[0].linha.nome").value("Dona Célia"))
                .andExpect(jsonPath("$[0].linha.nascimento").value("07/09")).andExpect(jsonPath("$[0].linha.situacao").value("CLIENTE"))
                .andExpect(jsonPath("$[0].linha.operadora").value("Porto Saúde")).andExpect(jsonPath("$[0].linha.plano").value("Prata"))
                .andExpect(jsonPath("$[0].duvida").value("Data do plano borrada"));
        assertThat(pedido).contains("\"model\":\"claude-opus-5-6\"", "image/jpeg", "json_schema", "\"fallbacks\":\"default\"").doesNotContain("foto@teste.local");
        mvc.perform(get("/api/pessoas").cookie(eu)).andExpect(jsonPath("$.total").value(0)); // ler não grava
        fim = "refusal";
        foto(eu, jpg).andExpect(status().isBadRequest()).andExpect(jsonPath("$.mensagem").value(containsString("Não consegui")));
        fim = "end_turn";
        codigo = 401;
        foto(eu, jpg).andExpect(status().isBadRequest()).andExpect(jsonPath("$.mensagem").value(containsString("Não consegui")));
        codigo = 200;
        foto(eu, jpg).andExpect(status().isBadRequest()).andExpect(jsonPath("$.mensagem").value(containsString("limite")));
    }

    @Test
    void limiteZeroNaoLiberaNenhumaFoto() throws Exception {
        conta("zero@teste.local");
        Long id = sql.sql("select id from corretor where email = 'zero@teste.local'").query(Long.class).single();
        var leitor = new LeitorDeFoto(sql, "chave-de-teste", "http://127.0.0.1:" + ia.getAddress().getPort(), "modelo", 0);
        byte[] jpg = new byte[20];
        jpg[0] = (byte) 0xFF;
        jpg[1] = (byte) 0xD8;
        assertThatThrownBy(() -> leitor.ler(id, jpg)).hasMessageContaining("limite");
    }

    @Test
    void exigeLogin() throws Exception {
        mvc.perform(post("/api/importacao").with(csrf())).andExpect(status().isUnauthorized());
        foto(null, new byte[20]).andExpect(status().isUnauthorized());
    }

    private Cookie conta(String email) throws Exception {
        return mvc.perform(post("/api/acesso/cadastro").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nome\":\"T\",\"email\":\"" + email + "\",\"senha\":\"segredo-123\"}")).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions enviar(String acao, Cookie eu, String... linhas) throws Exception {
        String corpo = java.util.Arrays.stream(linhas).collect(Collectors.joining(",", "{\"linhas\":[", "]}"));
        return mvc.perform(post("/api/importacao" + acao).with(csrf()).cookie(eu).contentType(MediaType.APPLICATION_JSON).content(corpo)).andExpect(status().isOk());
    }

    private ResultActions foto(Cookie eu, byte[] bytes) throws Exception {
        var req = multipart("/api/importacao/foto").file(new MockMultipartFile("arquivo", "f.jpg", "image/jpeg", bytes));
        if (eu != null) req.cookie(eu);
        return mvc.perform(req.with(csrf()));
    }

    private static String linha(String tipo, String nome, String telefone, String cnpj, String plano) {
        return "{\"tipo\":\"%s\",\"nome\":\"%s\",\"telefone\":\"%s\",\"cnpj\":\"%s\",\"dataPlano\":\"%s\",\"situacao\":\"%s\"}"
                .formatted(tipo, nome, telefone, cnpj, plano, plano.isEmpty() ? "POTENCIAL" : "CLIENTE");
    }
}
