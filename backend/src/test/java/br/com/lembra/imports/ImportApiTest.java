package br.com.lembra.imports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.lembra.common.CalendarRules;
import br.com.lembra.common.RuleException;
import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.http.Cookie;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.InputStreamSource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** The Anthropic API is simulated here: no test sends a photo out or costs money. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ImportApiTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    static HttpServer ai;
    static volatile String request;
    static volatile String stopReason = "end_turn";
    static volatile int statusCode = 200;

    @DynamicPropertySource
    static void fakeAi(DynamicPropertyRegistry p) throws Exception {
        ai = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        ai.createContext("/", exchange -> {
            request = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String cards = """
                    {"cards":[{"name":"Dona Célia","tradeName":"","cnpj":"","phone":"21 90000-0009","phone2":"","decisionMakerPhone":"",\
                    "hrPhone":"","contactPerson":"","birthDate":"7/9","status":"cliente","insurer":"Porto Saúde","plan":"Prata","planDate":"","lastContact":"","uncertainty":"Data do plano borrada"}]}""";
            byte[] r = ("{\"id\":\"msg_1\",\"type\":\"message\",\"role\":\"assistant\",\"model\":\"claude-opus-5-6\",\"stop_sequence\":null,\"stop_reason\":\""
                    + stopReason + "\",\"usage\":{\"input_tokens\":1,\"output_tokens\":1},\"content\":[{\"type\":\"text\",\"citations\":null,\"text\":\""
                    + cards.replace("\"", "\\\"") + "\"}]}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("content-type", "application/json");
            exchange.sendResponseHeaders(statusCode, r.length);
            exchange.getResponseBody().write(r);
            exchange.close();
        });
        ai.start();
        p.add("lembra.photo.api-key", () -> "test-key");
        p.add("lembra.photo.url", () -> "http://127.0.0.1:" + ai.getAddress().getPort());
        p.add("lembra.photo.daily-limit", () -> 3);
    }

    @AfterAll
    static void stopAi() { ai.stop(0); }

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;
    @Autowired
    TransactionTemplate transaction;

    private static final InputStreamSource JPG = new ByteArrayResource(new byte[] {(byte) 0xFF, (byte) 0xD8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0});

    @Test
    void reviewsSavesAllOrNothingAndFlagsDuplicates() throws Exception {
        Cookie me = signUp("importa@teste.local");
        String valid = row("PERSON", "Ana", "21900000001", "", ""), noPhone = row("PERSON", "Bia", "", "", ""),
                badDate = row("PERSON", "Caio", "21900000003", "", "31/02/2024"), company = row("COMPANY", "Loja", "", "11222333000181", "10/01/2025");
        send("", me, valid, noPhone).andExpect(jsonPath("$.saved").value(0)).andExpect(jsonPath("$.reviews[1].errors.phone").exists());
        mvc.perform(get("/api/people").cookie(me)).andExpect(jsonPath("$.total").value(0));
        send("/review", me, valid, valid, badDate, row("COMPANY", "", "", "1", ""))
                .andExpect(jsonPath("$.reviews[0].duplicate").isEmpty())
                .andExpect(jsonPath("$.reviews[1].duplicate").value("Repetido nesta lista"))
                .andExpect(jsonPath("$.reviews[2].errors.planDate").exists())
                .andExpect(jsonPath("$.reviews[3].errors.name").exists()).andExpect(jsonPath("$.reviews[3].errors.cnpj").exists());
        send("", me, valid, company).andExpect(jsonPath("$.saved").value(2));
        send("/review", me, valid, company).andExpect(jsonPath("$.reviews[0].duplicate").value("Já está cadastrado"))
                .andExpect(jsonPath("$.reviews[1].duplicate").value("Já está cadastrado"));
        mvc.perform(get("/api/companies").cookie(me)).andExpect(jsonPath("$.items[0].lastContact").value("2025-01-10"));
        send("/review", signUp("outro@teste.local"), valid).andExpect(jsonPath("$.reviews[0].duplicate").isEmpty());
    }

    @Test
    void twoThousandContactsAtOnce() throws Exception {
        Cookie me = signUp("muitos@teste.local");
        String[] rows = IntStream.range(0, 2000).mapToObj(i -> row("PERSON", "P" + i, "219%08d".formatted(i), "", "")).toArray(String[]::new);
        long start = System.nanoTime();
        send("", me, rows).andExpect(jsonPath("$.saved").value(2000));
        assertThat((System.nanoTime() - start) / 1e9).isLessThan(10);
    }

    @Test
    void photoBecomesReviewListWithDailyLimit() throws Exception {
        Cookie me = signUp("foto@teste.local");
        mvc.perform(get("/api/imports").cookie(me)).andExpect(jsonPath("$.photoEnabled").value(true));
        photo(me, "isto não é uma foto".getBytes()).andExpect(status().isBadRequest());
        byte[] jpg = new byte[20];
        jpg[0] = (byte) 0xFF;
        jpg[1] = (byte) 0xD8;
        photo(me, jpg).andExpect(status().isOk()).andExpect(jsonPath("$[0].row.name").value("Dona Célia"))
                .andExpect(jsonPath("$[0].row.birthDate").value("07/09")).andExpect(jsonPath("$[0].row.status").value("CLIENT"))
                .andExpect(jsonPath("$[0].row.insurer").value("Porto Saúde")).andExpect(jsonPath("$[0].row.plan").value("Prata"))
                .andExpect(jsonPath("$[0].uncertainty").value("Data do plano borrada"));
        assertThat(request).contains("\"model\":\"claude-opus-5-6\"", "image/jpeg", "json_schema", "\"fallbacks\":\"default\"").doesNotContain("foto@teste.local");
        mvc.perform(get("/api/people").cookie(me)).andExpect(jsonPath("$.total").value(0)); // reading does not save
        stopReason = "refusal";
        photo(me, jpg).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(containsString("Não consegui")));
        stopReason = "end_turn";
        statusCode = 401;
        photo(me, jpg).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(containsString("Não consegui")));
        statusCode = 200;
        photo(me, jpg).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(containsString("limite")));
    }

    @Test
    void zeroLimitAllowsNoPhotos() throws Exception {
        signUp("zero@teste.local");
        Long id = sql.sql("select id from broker where email = 'zero@teste.local'").query(Long.class).single();
        assertThatThrownBy(() -> photoReader(0, 200).read(id, JPG)).hasMessageContaining("limite de 0");
    }

    /** Simultaneous photos of different brokers cannot pass the total, which protects the bill. */
    @Test
    void totalLimitHoldsForAllBrokersTogether() throws Exception {
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            signUp("total" + i + "@teste.local");
            ids.add(sql.sql("select id from broker where email = ?").param("total" + i + "@teste.local").query(Long.class).single());
        }
        int before = photosToday();
        var refused = new AtomicInteger();
        try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
            for (Long id : ids) threads.submit(() -> {
                try {
                    photoReader(40, before + 5).read(id, JPG); // one reader each, so only the database can hold the limit
                } catch (RuleException e) {
                    if (e.getMessage().contains("limite de fotos de hoje")) refused.incrementAndGet();
                }
                return null;
            });
        }
        assertThat(refused).hasValue(7);
        assertThat(photosToday()).isEqualTo(before + 5);
    }

    @Test
    void hugePageNumberIsAnEmptyPage() throws Exception {
        Cookie me = signUp("pagina@teste.local");
        for (String list : List.of("people", "companies"))
            for (int page : new int[] {Integer.MAX_VALUE, -1})
                mvc.perform(get("/api/" + list).param("page", "" + page).cookie(me)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
    }

    private PhotoReader photoReader(int dailyLimit, int totalDailyLimit) {
        return new PhotoReader(sql, transaction, "test-key", "http://127.0.0.1:" + ai.getAddress().getPort(), "model", dailyLimit, totalDailyLimit);
    }

    private int photosToday() {
        return sql.sql("select coalesce(sum(count), 0) from photo_reading where day = ?").param(CalendarRules.today()).query(Integer.class).single();
    }

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(post("/api/imports").with(csrf())).andExpect(status().isUnauthorized());
        photo(null, new byte[20]).andExpect(status().isUnauthorized());
    }

    private Cookie signUp(String email) throws Exception {
        return mvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"T\",\"email\":\"" + email + "\",\"password\":\"segredo-123\"}")).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions send(String action, Cookie me, String... rows) throws Exception {
        String body = java.util.Arrays.stream(rows).collect(Collectors.joining(",", "{\"rows\":[", "]}"));
        return mvc.perform(post("/api/imports" + action).with(csrf()).cookie(me).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
    }

    private ResultActions photo(Cookie me, byte[] bytes) throws Exception {
        var req = multipart("/api/imports/photo").file(new MockMultipartFile("file", "f.jpg", "image/jpeg", bytes));
        if (me != null) req.cookie(me);
        return mvc.perform(req.with(csrf()));
    }

    private static String row(String type, String name, String phone, String cnpj, String plan) {
        return "{\"type\":\"%s\",\"name\":\"%s\",\"phone\":\"%s\",\"cnpj\":\"%s\",\"planDate\":\"%s\",\"status\":\"%s\"}"
                .formatted(type, name, phone, cnpj, plan, plan.isEmpty() ? "LEAD" : "CLIENT");
    }
}
