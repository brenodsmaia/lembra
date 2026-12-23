package br.com.crmcorretor;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.crmcorretor.comum.Calendario;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Usa a API de ponta a ponta, com um PostgreSQL de verdade (precisa do Docker aberto). */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ApiTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer banco = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;

    private final LocalDate hoje = Calendario.hoje();

    @Test
    void semLoginNaoEntraESemCsrfNaoGrava() throws Exception {
        mvc.perform(get("/api/pessoas")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/agenda?de=2026-01-01&ate=2026-01-31")).andExpect(status().isUnauthorized());
        Cookie eu = conta("csrf@teste.local");
        mvc.perform(post("/api/exemplos").cookie(eu)).andExpect(status().isForbidden());
    }

    @Test
    void contaLoginESaida() throws Exception {
        Cookie eu = conta("login@teste.local");
        mvc.perform(get("/api/acesso/eu").cookie(eu)).andExpect(jsonPath("$.email").value("login@teste.local"));
        enviar(post("/api/acesso/cadastro"), null, "{'nome':'X','email':'LOGIN@teste.local','senha':'segredo-123'}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.email").exists());
        enviar(post("/api/acesso/entrar"), null, "{'email':'Login@teste.local','senha':'segredo-123'}").andExpect(status().isOk());
        enviar(post("/api/acesso/sair"), eu, "{}").andExpect(status().isNoContent());
        mvc.perform(get("/api/acesso/eu").cookie(eu)).andExpect(status().isUnauthorized());
        for (int i = 0; i < 10; i++)
            enviar(post("/api/acesso/entrar"), null, "{'email':'login@teste.local','senha':'errada'}").andExpect(status().isBadRequest());
        enviar(post("/api/acesso/entrar"), null, "{'email':'login@teste.local','senha':'segredo-123'}").andExpect(status().isBadRequest());
    }

    @Test
    void umCorretorNaoAcessaOsCadastrosDeOutro() throws Exception {
        Cookie ana = conta("ana@teste.local"), rui = conta("rui@teste.local");
        for (String[] caso : new String[][] {{"/api/pessoas", pessoa("Cliente da Ana")}, {"/api/empresas", empresa("11222333000181")}}) {
            String url = caso[0] + "/" + id(enviar(post(caso[0]), ana, caso[1]).andExpect(status().isCreated()));
            mvc.perform(get(url).cookie(ana)).andExpect(status().isOk());
            mvc.perform(get(url).cookie(rui)).andExpect(status().isNotFound());
            enviar(put(url), rui, caso[1]).andExpect(status().isNotFound());
            enviar(put(url + "/ultimo-contato"), rui, "{'data':'" + hoje + "'}").andExpect(status().isNotFound());
            enviar(put(url + "/parabens"), rui, "{}").andExpect(status().isNotFound());
            enviar(delete(url + "/parabens"), rui, "{}").andExpect(status().isNotFound());
            enviar(delete(url), rui, "{}").andExpect(status().isNotFound());
            mvc.perform(get(caso[0]).cookie(rui)).andExpect(jsonPath("$.total").value(0));
            agenda(rui, hoje).andExpect(jsonPath("$.tarefas", hasSize(0)));
            enviar(delete(url), ana, "{}").andExpect(status().isNoContent());
        }
    }

    @Test
    void mudarContatoEPeriodoRecalculaAAgenda() throws Exception {
        Cookie eu = conta("agenda@teste.local");
        enviar(post("/api/exemplos"), eu, "{}").andExpect(status().isNoContent());
        enviar(post("/api/exemplos"), eu, "{}").andExpect(status().isBadRequest());
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[0].tipo").value("ANIVERSARIO"))
                .andExpect(jsonPath("$.tarefas[?(@.tipo=='CONTATO')].titulo", hasSize(4)))
                .andExpect(jsonPath("$.tarefas[?(@.atrasadoDesde != null)].titulo", hasSize(2)));

        String bruno = "/api/pessoas/" + id(mvc.perform(get("/api/pessoas?busca=bruno").cookie(eu)), "$.itens[0].id");
        enviar(put(bruno + "/ultimo-contato"), eu, "{'data':'" + hoje + "'}").andExpect(status().isOk())
                .andExpect(jsonPath("$.proximoContato").value(hoje.plusMonths(2).toString()));
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[?(@.titulo=='Bruno Lima')]", hasSize(0)));
        agenda(eu, hoje.plusMonths(2)).andExpect(jsonPath("$.tarefas[?(@.titulo=='Bruno Lima')]", hasSize(1)));
        enviar(put("/api/periodos"), eu, "{'mesesPessoas':5,'mesesEmpresas':3}").andExpect(status().isOk());
        agenda(eu, hoje.plusMonths(5)).andExpect(jsonPath("$.tarefas[?(@.titulo=='Bruno Lima')]", hasSize(1)));
        enviar(put("/api/periodos"), eu, "{'mesesPessoas':0,'mesesEmpresas':3}").andExpect(status().isBadRequest());
        enviar(put(bruno + "/ultimo-contato"), eu, "{'data':'" + hoje.plusDays(2) + "'}").andExpect(status().isBadRequest());

        String diego = "/api/pessoas/" + id(mvc.perform(get("/api/pessoas?busca=diego").cookie(eu)), "$.itens[0].id");
        enviar(put(diego + "/parabens"), eu, "{}").andExpect(status().isNoContent());
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[?(@.tipo=='ANIVERSARIO')]", hasSize(0)));
        enviar(delete(diego + "/parabens"), eu, "{}").andExpect(status().isNoContent());
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[?(@.tipo=='ANIVERSARIO')]", hasSize(1)));
    }

    @Test
    void ultimoContatoComecaNaDataDoPlanoOuHoje() throws Exception {
        Cookie eu = conta("datas@teste.local");
        LocalDate plano = hoje.minusDays(40);
        enviar(post("/api/pessoas"), eu, "{'nome':'A','telefone':'(21) 90000-0001','situacao':'CLIENTE','dataPlano':'" + plano + "'}")
                .andExpect(jsonPath("$.ultimoContato").value(plano.toString())).andExpect(jsonPath("$.telefone").value("21900000001"));
        enviar(post("/api/pessoas"), eu, pessoa("B")).andExpect(jsonPath("$.ultimoContato").value(hoje.toString()));
        enviar(post("/api/pessoas"), eu, "{'nome':'C','telefone':'21900000001','situacao':'CLIENTE'}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.dataPlano").exists());
    }

    @Test
    void validacaoEBusca() throws Exception {
        Cookie eu = conta("busca@teste.local");
        enviar(post("/api/empresas"), eu, empresa("11222333000182")).andExpect(jsonPath("$.campos.cnpj").exists());
        enviar(post("/api/pessoas"), eu, "{'nome':' ','telefone':'12','nascimento':'31/02','situacao':'POTENCIAL'}")
                .andExpect(jsonPath("$.campos.nome").exists()).andExpect(jsonPath("$.campos.telefone").exists())
                .andExpect(jsonPath("$.campos.nascimento").exists());
        enviar(post("/api/exemplos"), eu, "{}").andExpect(status().isNoContent());
        mvc.perform(get("/api/pessoas").cookie(eu)).andExpect(jsonPath("$.itens[*].nome",
                contains("Ana Souza", "Bruno Lima", "Carla Mendes", "Diego Rocha")));
        mvc.perform(get("/api/pessoas").param("busca", "(21) 90000-0002").cookie(eu)).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/pessoas").param("busca", "%").cookie(eu)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/empresas").param("busca", "marta").cookie(eu)).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/empresas").param("busca", "EX.EMP.LO0/0001").cookie(eu)).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void buscaIgnoraAcentosEOrdemDasPalavras() throws Exception {
        Cookie eu = conta("acentos@teste.local");
        enviar(post("/api/pessoas"), eu, pessoa("Beatriz Conceição Horta").replace("}", ",'operadora':'SulAmérica Saúde','plano':'Clássico'}"));
        enviar(post("/api/pessoas"), eu, pessoa("Loja 24 Ana"));
        enviar(post("/api/empresas"), eu, empresa("11222333000181").replace("}", ",'responsavel':'João Ávila'}")).andExpect(status().isCreated());
        String[][] casos = {{"beatriz horta", "1"}, {"horta  BEATRIZ", "1"}, {"conceicao", "1"}, {"CONCEIÇÃO", "1"}, {"beatriz sulamerica classico", "1"},
                {"beatriz souza", "0"}, {"loja 24", "1"}, {"_", "0"}, {"\\", "0"}, {" ", "2"}, {"", "2"}};
        for (String[] c : casos)
            mvc.perform(get("/api/pessoas").param("busca", c[0]).cookie(eu)).andExpect(jsonPath("$.total").value(Integer.parseInt(c[1])));
        mvc.perform(get("/api/empresas").param("busca", "joao avila").cookie(eu)).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/empresas").param("busca", "11.222.333").cookie(eu)).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void filtrosDaListaEResponsavelNaAgenda() throws Exception {
        Cookie eu = conta("filtros@teste.local");
        String antigo = ",'ultimoContato':'" + hoje.minusMonths(4) + "'";
        for (String[] c : new String[][] {{"/api/pessoas", pessoa("Ana")}, {"/api/empresas", empresa("11222333000181")}}) {
            String cliente = c[1].replace("'POTENCIAL'", "'CLIENTE','dataPlano':'" + hoje.minusYears(1) + "'").replace("}", antigo + ",'responsavel':'Jorge'}");
            enviar(post(c[0]), eu, cliente).andExpect(status().isCreated());
            enviar(post(c[0]), eu, c[1].replace("11222333000181", "11444777000161").replace("Ana", "Bia")).andExpect(status().isCreated());
            String[][] casos = {{"TODOS", "2"}, {"ATRASADOS", "1"}, {"CLIENTES", "1"}, {"POTENCIAIS", "1"}};
            for (String[] f : casos)
                mvc.perform(get(c[0]).param("filtro", f[0]).cookie(eu)).andExpect(jsonPath("$.total").value(Integer.parseInt(f[1])));
            mvc.perform(get(c[0]).param("filtro", "ATRASADOS").param("busca", "zzz").cookie(eu)).andExpect(jsonPath("$.total").value(0));
            mvc.perform(get(c[0]).param("filtro", "OUTRO").cookie(eu)).andExpect(status().isBadRequest());
        }
        Cookie outro = conta("filtros2@teste.local"); // ninguém vê os cadastros de outro corretor
        for (String url : new String[] {"/api/pessoas", "/api/empresas"})
            for (String f : new String[] {"TODOS", "ATRASADOS", "CLIENTES", "POTENCIAIS"})
                mvc.perform(get(url).param("filtro", f).cookie(outro)).andExpect(jsonPath("$.total").value(0));
        enviar(put("/api/periodos"), eu, "{'mesesPessoas':5,'mesesEmpresas':3}").andExpect(status().isOk());
        mvc.perform(get("/api/pessoas?filtro=ATRASADOS").cookie(eu)).andExpect(jsonPath("$.total").value(0));
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas", hasSize(1))).andExpect(jsonPath("$.tarefas[0].responsavel").value("Jorge"));
    }

    @Test
    void operadoraEPlanoAparecemNaListaNaBuscaENaAgenda() throws Exception {
        Cookie eu = conta("plano@teste.local");
        String plano = ",'operadora':' Bradesco Saúde ','plano':'Top Nacional','ultimoContato':'" + hoje.minusMonths(5) + "'}";
        String url = "/api/pessoas/" + id(enviar(post("/api/pessoas"), eu, pessoa("Com Plano").replace("}", plano)).andExpect(status().isCreated()));
        enviar(post("/api/empresas"), eu, empresa("11222333000181").replace("}", plano)).andExpect(status().isCreated());
        enviar(post("/api/pessoas"), eu, pessoa("Sem Plano")).andExpect(status().isCreated());
        for (String lista : new String[] {"/api/pessoas", "/api/empresas"})
            mvc.perform(get(lista + "?busca=bradesco").cookie(eu)).andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.itens[0].operadora").value("Bradesco Saúde")).andExpect(jsonPath("$.itens[0].plano").value("Top Nacional"));
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[0].operadora").value("Bradesco Saúde")).andExpect(jsonPath("$.tarefas[1].plano").value("Top Nacional"));
        enviar(put(url), eu, pessoa("Com Plano")).andExpect(jsonPath("$.operadora").isEmpty());
        enviar(put(url), eu, pessoa("Com Plano").replace("}", ",'operadora':'" + "x".repeat(81) + "'}")).andExpect(jsonPath("$.campos.operadora").exists());
    }

    @Test
    void aniversarioComAnoMostraAIdadeENaoRepeteParabens() throws Exception {
        Cookie eu = conta("idade@teste.local");
        String diaMes = "%02d/%02d".formatted(hoje.getDayOfMonth(), hoje.getMonthValue());
        String url = "/api/pessoas/" + id(enviar(post("/api/pessoas"), eu, pessoa("Ana").replace("}", ",'nascimento':'" + diaMes + "'}")));
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[0].idade").isEmpty());
        String comAno = pessoa("Ana").replace("}", ",'nascimento':'" + diaMes + "/1980'}");
        enviar(put(url), eu, comAno).andExpect(jsonPath("$.nascimento").value(diaMes + "/1980"));
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas[0].idade").value(hoje.getYear() - 1980));
        enviar(put(url), eu, pessoa("Ana").replace("}", ",'nascimento':'" + diaMes + "'}"));
        enviar(put(url + "/parabens"), eu, "{}").andExpect(status().isNoContent());
        enviar(put(url), eu, comAno).andExpect(status().isOk()); // incluir o ano não traz os parabéns de volta
        agenda(eu, hoje).andExpect(jsonPath("$.tarefas", hasSize(0)));
    }

    private Cookie conta(String email) throws Exception {
        return enviar(post("/api/acesso/cadastro"), null, "{'nome':'Teste','email':'" + email + "','senha':'segredo-123'}")
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions enviar(MockHttpServletRequestBuilder req, Cookie sessao, String json) throws Exception {
        if (sessao != null) req.cookie(sessao);
        return mvc.perform(req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }

    private ResultActions agenda(Cookie sessao, LocalDate dia) throws Exception {
        return mvc.perform(get("/api/agenda").param("de", dia.toString()).param("ate", dia.toString()).cookie(sessao)).andExpect(status().isOk());
    }

    private static String id(ResultActions r) throws Exception { return id(r, "$.id"); }

    private static String id(ResultActions r, String caminho) throws Exception {
        return JsonPath.read(r.andReturn().getResponse().getContentAsString(), caminho).toString();
    }

    private static String pessoa(String nome) { return "{'nome':'" + nome + "','telefone':'21900000001','situacao':'POTENCIAL'}"; }

    private static String empresa(String cnpj) { return "{'nomeFantasia':'Empresa','cnpj':'" + cnpj + "','situacao':'POTENCIAL'}"; }
}
