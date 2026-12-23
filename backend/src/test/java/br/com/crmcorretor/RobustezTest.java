package br.com.crmcorretor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.crmcorretor.comum.Calendario;
import br.com.crmcorretor.pessoas.PessoaRepository;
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

/** Situações ruins: pedidos simultâneos, dados malformados e o que vai parar nos logs. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
class RobustezTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer banco = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    PessoaRepository pessoas;
    @Autowired
    PlatformTransactionManager transacoes;
    @Autowired
    JdbcClient sql;

    @Test
    void tentativasSimultaneasNaoPassamDoLimite() throws Exception {
        conta("forca@teste.local");
        List<String> respostas = aoMesmoTempo(40, () -> corpo(post("/api/acesso/entrar"), null, "{'email':'forca@teste.local','senha':'errada'}"));
        assertThat(respostas.stream().filter(r -> r.contains("incorretos"))).hasSizeLessThanOrEqualTo(10);
    }

    @Test
    void emailGiganteNoLoginERecusadoAntesDeIrParaAMemoria() throws Exception {
        assertThat(corpo(post("/api/acesso/entrar"), null, "{'email':'" + "a".repeat(5000) + "','senha':'x'}")).contains("Use até 180");
    }

    @Test
    void dadosPessoaisESenhaNaoVaoParaOLog(CapturedOutput log) throws Exception {
        conta("sigiloso@teste.local");
        assertThat(corpo(post("/api/acesso/cadastro"), null, "{'nome':'X','email':'sigiloso@teste.local','senha':'segredo-123'}")).contains("Já existe");
        assertThat(corpo(post("/api/acesso/entrar"), null, "{'email':'x@teste.local','senha':senhaSemAspas}")).contains("mensagem");
        assertThat(banco.getLogs()).doesNotContain("sigiloso@teste.local");
        // Erro direto no banco: o PostgreSQL devolve a linha inteira no detalhe da mensagem.
        try {
            sql.sql("insert into corretor (nome, email, senha_hash) values ('X', 'sigiloso@teste.local', 'x')").update();
        } catch (RuntimeException e) {
            assertThat(e.getMessage()).contains("duplicate key").doesNotContain("sigiloso@teste.local)");
        }
        assertThat(log.getAll()).doesNotContain("sigiloso@teste.local").doesNotContain("senhaSemAspas");
    }

    @Test
    void contatoEParabensAoMesmoTempoNaoSeApagam() throws Exception {
        Cookie eu = conta("simultaneo@teste.local");
        Long id = pessoa(eu);
        var outra = new TransactionTemplate(transacoes);
        outra.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
        new TransactionTemplate(transacoes).executeWithoutResult(a -> {
            var p = pessoas.findById(id).orElseThrow();
            outra.executeWithoutResult(b -> pessoas.findById(id).orElseThrow().darParabens());
            p.registrarContato(Calendario.hoje().minusDays(5));
        });
        var p = pessoas.findById(id).orElseThrow();
        assertThat(p.getUltimoContato()).isEqualTo(Calendario.hoje().minusDays(5));
        assertThat(p.getParabensAno()).isEqualTo(Calendario.hoje().getYear());
    }

    @Test
    void excluirDuasVezesAoMesmoTempoRespondeNaoEncontrado() throws Exception {
        Cookie eu = conta("excluir@teste.local");
        Long id = pessoa(eu);
        CompletableFuture<Integer> segundo = new CompletableFuture<>();
        new TransactionTemplate(transacoes).executeWithoutResult(a -> {
            sql.sql("delete from pessoa where id = :id").param("id", id).update();
            Thread.startVirtualThread(() -> {
                try {
                    segundo.complete(codigo(delete("/api/pessoas/" + id), eu, "{}"));
                } catch (Throwable e) {
                    segundo.completeExceptionally(e);
                }
            });
            esperarBloqueio();
        });
        assertThat(segundo.get(10, TimeUnit.SECONDS)).isEqualTo(404);
    }

    @Test
    void primeiroPeriodoSalvoDuasVezesAoMesmoTempo() throws Exception {
        for (int i = 0; i < 5; i++) {
            Cookie eu = conta("periodo" + i + "@teste.local");
            assertThat(aoMesmoTempo(8, () -> codigo(put("/api/periodos"), eu, "{'mesesPessoas':4,'mesesEmpresas':6}"))).containsOnly(200);
            mvc.perform(get("/api/periodos").cookie(eu)).andExpect(jsonPath("$.mesesPessoas").value(4));
        }
    }

    @Test
    void exemplosPedidosDuasVezesAoMesmoTempoNaoDuplicam() throws Exception {
        Cookie eu = conta("exemplos@teste.local");
        aoMesmoTempo(8, () -> codigo(post("/api/exemplos"), eu, "{}"));
        mvc.perform(get("/api/pessoas").cookie(eu)).andExpect(jsonPath("$.total").value(4));
    }

    @Test
    @Timeout(value = 20, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
    void agendaDeUmAnoAbsurdoERecusada() throws Exception {
        Cookie eu = conta("absurdo@teste.local");
        pessoa(eu);
        assertThat(codigo(get("/api/agenda").param("de", "+99999999-01-01").param("ate", "+99999999-01-31"), eu, "")).isEqualTo(400);
        LocalDate longe = Calendario.hoje().plusYears(20);
        assertThat(codigo(get("/api/agenda").param("de", longe.toString()).param("ate", longe.toString()), eu, "")).isEqualTo(200);
    }

    @Test
    void caractereNuloNaoViraErroInterno() throws Exception {
        Cookie eu = conta("nulo@teste.local");
        assertThat(codigo(post("/api/pessoas"), eu, "{'nome':'A\\u0000B','telefone':'21900000001','situacao':'POTENCIAL'}")).isEqualTo(400);
        assertThat(codigo(get("/api/pessoas").param("busca", "a\0b"), eu, "")).isEqualTo(400);
    }

    private void esperarBloqueio() {
        for (int i = 0; i < 200; i++) {
            if (sql.sql("select count(*) from pg_locks where not granted").query(Integer.class).single() > 0) return;
            try { Thread.sleep(25); } catch (InterruptedException e) { throw new IllegalStateException(e); }
        }
        throw new AssertionError("O segundo pedido não chegou ao banco.");
    }

    private static <T> List<T> aoMesmoTempo(int vezes, Callable<T> acao) throws Exception {
        try (var tarefas = Executors.newVirtualThreadPerTaskExecutor()) {
            List<T> respostas = new ArrayList<>();
            for (Future<T> f : tarefas.invokeAll(Collections.nCopies(vezes, acao))) respostas.add(f.get());
            return respostas;
        }
    }

    private Cookie conta(String email) throws Exception {
        return mvc.perform(pedido(post("/api/acesso/cadastro"), null, "{'nome':'Teste','email':'" + email + "','senha':'segredo-123'}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
    }

    private Long pessoa(Cookie eu) throws Exception {
        return ((Number) JsonPath.read(corpo(post("/api/pessoas"), eu, "{'nome':'P','telefone':'21900000001','situacao':'POTENCIAL'}"), "$.id")).longValue();
    }

    private String corpo(MockHttpServletRequestBuilder req, Cookie sessao, String json) throws Exception {
        return mvc.perform(pedido(req, sessao, json)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private int codigo(MockHttpServletRequestBuilder req, Cookie sessao, String json) throws Exception {
        return mvc.perform(pedido(req, sessao, json)).andReturn().getResponse().getStatus();
    }

    private static MockHttpServletRequestBuilder pedido(MockHttpServletRequestBuilder req, Cookie sessao, String json) {
        if (sessao != null) req.cookie(sessao);
        return (MockHttpServletRequestBuilder) req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"'));
    }
}
