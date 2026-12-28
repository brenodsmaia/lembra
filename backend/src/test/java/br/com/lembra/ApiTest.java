package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.lembra.common.CalendarRules;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Uses the API end to end with a real PostgreSQL (Docker must be running). */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ApiTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient sql;

    private final LocalDate today = CalendarRules.today();

    @Test
    void loginAndCsrfAreRequired() throws Exception {
        mvc.perform(get("/api/people")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/schedule?from=2026-01-01&to=2026-01-31")).andExpect(status().isUnauthorized());
        Cookie me = signUp("csrf@teste.local");
        mvc.perform(post("/api/samples").cookie(me)).andExpect(status().isForbidden());
    }

    @Test
    void signUpLoginAndLogout() throws Exception {
        Cookie me = signUp("login@teste.local");
        mvc.perform(get("/api/auth/me").cookie(me)).andExpect(jsonPath("$.email").value("login@teste.local"));
        send(post("/api/auth/register"), null, "{'name':'X','email':'LOGIN@teste.local','password':'segredo-123'}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.email").exists());
        send(post("/api/auth/login"), null, "{'email':'Login@teste.local','password':'segredo-123'}").andExpect(status().isOk());
        send(post("/api/auth/logout"), me, "{}").andExpect(status().isNoContent());
        mvc.perform(get("/api/auth/me").cookie(me)).andExpect(status().isUnauthorized());
        for (int i = 0; i < 10; i++)
            send(post("/api/auth/login"), null, "{'email':'login@teste.local','password':'errada'}").andExpect(status().isBadRequest());
        send(post("/api/auth/login"), null, "{'email':'login@teste.local','password':'segredo-123'}").andExpect(status().isTooManyRequests());
    }

    /** The settings of this class have no mail server, as in a new install. */
    @Test
    void withoutAMailServerNothingIsOfferedAndNothingFails() throws Exception {
        mvc.perform(get("/api/auth/options")).andExpect(status().isOk()).andExpect(jsonPath("$.emailEnabled").value(false));
        Cookie me = signUp("semcorreio@teste.local");
        mvc.perform(get("/api/auth/account").cookie(me)).andExpect(jsonPath("$.emailEnabled").value(false)).andExpect(jsonPath("$.emailConfirmed").value(false));
        send(post("/api/auth/password/forgot"), null, "{'email':'semcorreio@teste.local'}").andExpect(status().isAccepted());
        long id = sql.sql("select id from broker where email = 'semcorreio@teste.local'").query(Long.class).single();
        send(post("/api/auth/email/confirmation"), me, "{'brokerId':" + id + "}").andExpect(status().isAccepted());
        assertThat(sql.sql("select count(*) from account_token").query(Integer.class).single()).isZero();
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
    }

    /** The session user is also a Principal, whose getName() is the id. The screen needs the broker's real name. */
    @Test
    void accountResponsesHaveTheBrokersNameNotTheId() throws Exception {
        String login = "{'email':'nome@teste.local','password':'segredo-123'}";
        ResultActions registered = send(post("/api/auth/register"), null, login.replace("}", ",'name':'Maria Corretora'}")).andExpect(status().isCreated());
        Cookie me = registered.andReturn().getResponse().getCookie("SESSION");
        for (ResultActions r : List.of(registered, send(post("/api/auth/login"), null, login), mvc.perform(get("/api/auth/me").cookie(me))))
            r.andExpect(jsonPath("$.name").value("Maria Corretora")).andExpect(jsonPath("$.email").value("nome@teste.local"))
                    .andExpect(jsonPath("$.id").isNumber()).andExpect(jsonPath("$.length()").value(3));
        String id = id(registered);
        assertThat(sql.sql("select distinct principal_name from spring_session where principal_name = :id").param("id", id).query(String.class).list()).containsExactly(id);
    }

    @Test
    void brokersCannotAccessEachOthersContacts() throws Exception {
        Cookie ana = signUp("ana@teste.local"), rui = signUp("rui@teste.local");
        for (String[] testCase : new String[][] {{"/api/people", person("Cliente da Ana")}, {"/api/companies", company("11222333000181")}}) {
            String url = testCase[0] + "/" + id(send(post(testCase[0]), ana, testCase[1]).andExpect(status().isCreated()));
            mvc.perform(get(url).cookie(ana)).andExpect(status().isOk());
            mvc.perform(get(url).cookie(rui)).andExpect(status().isNotFound());
            send(put(url), rui, testCase[1]).andExpect(status().isNotFound());
            send(put(url + "/last-contact"), rui, "{'date':'" + today + "'}").andExpect(status().isNotFound());
            send(put(url + "/congratulations"), rui, "{}").andExpect(status().isNotFound());
            send(delete(url + "/congratulations"), rui, "{}").andExpect(status().isNotFound());
            send(delete(url), rui, "{}").andExpect(status().isNotFound());
            mvc.perform(get(testCase[0]).cookie(rui)).andExpect(jsonPath("$.total").value(0));
            schedule(rui, today).andExpect(jsonPath("$.tasks", hasSize(0)));
            send(delete(url), ana, "{}").andExpect(status().isNoContent());
        }
    }

    @Test
    void contactAndIntervalChangesUpdateTheSchedule() throws Exception {
        Cookie me = signUp("agenda@teste.local");
        send(post("/api/samples"), me, "{}").andExpect(status().isNoContent());
        send(post("/api/samples"), me, "{}").andExpect(status().isBadRequest());
        schedule(me, today).andExpect(jsonPath("$.tasks[0].type").value("BIRTHDAY"))
                .andExpect(jsonPath("$.tasks[?(@.type=='FOLLOW_UP')].title", hasSize(4)))
                .andExpect(jsonPath("$.tasks[?(@.overdueSince != null)].title", hasSize(2)));

        String bruno = "/api/people/" + id(mvc.perform(get("/api/people?search=bruno").cookie(me)), "$.items[0].id");
        send(put(bruno + "/last-contact"), me, "{'date':'" + today + "'}").andExpect(status().isOk())
                .andExpect(jsonPath("$.nextContact").value(today.plusMonths(2).toString()));
        schedule(me, today).andExpect(jsonPath("$.tasks[?(@.title=='Bruno Lima')]", hasSize(0)));
        schedule(me, today.plusMonths(2)).andExpect(jsonPath("$.tasks[?(@.title=='Bruno Lima')]", hasSize(1)));
        send(put("/api/reminders"), me, "{'personMonths':5,'companyMonths':3}").andExpect(status().isOk());
        schedule(me, today.plusMonths(5)).andExpect(jsonPath("$.tasks[?(@.title=='Bruno Lima')]", hasSize(1)));
        send(put("/api/reminders"), me, "{'personMonths':0,'companyMonths':3}").andExpect(status().isBadRequest());
        send(put(bruno + "/last-contact"), me, "{'date':'" + today.plusDays(2) + "'}").andExpect(status().isBadRequest());

        String diego = "/api/people/" + id(mvc.perform(get("/api/people?search=diego").cookie(me)), "$.items[0].id");
        send(put(diego + "/congratulations"), me, "{}").andExpect(status().isNoContent());
        schedule(me, today).andExpect(jsonPath("$.tasks[?(@.type=='BIRTHDAY')]", hasSize(0)));
        send(delete(diego + "/congratulations"), me, "{}").andExpect(status().isNoContent());
        schedule(me, today).andExpect(jsonPath("$.tasks[?(@.type=='BIRTHDAY')]", hasSize(1)));
    }

    @Test
    void lastContactDefaultsToPlanDateOrToday() throws Exception {
        Cookie me = signUp("datas@teste.local");
        LocalDate plan = today.minusDays(40);
        send(post("/api/people"), me, "{'name':'A','phone':'(21) 90000-0001','status':'CLIENT','planDate':'" + plan + "'}")
                .andExpect(jsonPath("$.lastContact").value(plan.toString())).andExpect(jsonPath("$.phone").value("21900000001"));
        send(post("/api/people"), me, person("B")).andExpect(jsonPath("$.lastContact").value(today.toString()));
        send(post("/api/people"), me, "{'name':'C','phone':'21900000001','status':'CLIENT'}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.planDate").exists());
    }

    @Test
    void validationAndSearch() throws Exception {
        Cookie me = signUp("busca@teste.local");
        send(post("/api/companies"), me, company("11222333000182")).andExpect(jsonPath("$.fields.cnpj").exists());
        send(post("/api/people"), me, "{'name':' ','phone':'12','birthDate':'31/02','status':'LEAD'}")
                .andExpect(jsonPath("$.fields.name").exists()).andExpect(jsonPath("$.fields.phone").exists())
                .andExpect(jsonPath("$.fields.birthDate").exists());
        send(post("/api/samples"), me, "{}").andExpect(status().isNoContent());
        mvc.perform(get("/api/people").cookie(me)).andExpect(jsonPath("$.items[*].name",
                contains("Ana Souza", "Bruno Lima", "Carla Mendes", "Diego Rocha")));
        mvc.perform(get("/api/people").param("search", "(21) 90000-0002").cookie(me)).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/people").param("search", "%").cookie(me)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/companies").param("search", "marta").cookie(me)).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/companies").param("search", "EX.EMP.LO0/0001").cookie(me)).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void searchIgnoresAccentsAndWordOrder() throws Exception {
        Cookie me = signUp("acentos@teste.local");
        send(post("/api/people"), me, person("Beatriz Conceição Horta").replace("}", ",'insurer':'SulAmérica Saúde','plan':'Clássico'}"));
        send(post("/api/people"), me, person("Loja 24 Ana"));
        send(post("/api/companies"), me, company("11222333000181").replace("}", ",'contactPerson':'João Ávila'}")).andExpect(status().isCreated());
        String[][] testCases = {{"beatriz horta", "1"}, {"horta  BEATRIZ", "1"}, {"conceicao", "1"}, {"CONCEIÇÃO", "1"}, {"beatriz sulamerica classico", "1"},
                {"beatriz souza", "0"}, {"loja 24", "1"}, {"_", "0"}, {"\\", "0"}, {" ", "2"}, {"", "2"}};
        for (String[] c : testCases)
            mvc.perform(get("/api/people").param("search", c[0]).cookie(me)).andExpect(jsonPath("$.total").value(Integer.parseInt(c[1])));
        mvc.perform(get("/api/companies").param("search", "joao avila").cookie(me)).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/companies").param("search", "11.222.333").cookie(me)).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void listFiltersAndContactPersonInSchedule() throws Exception {
        Cookie me = signUp("filtros@teste.local");
        String old = ",'lastContact':'" + today.minusMonths(4) + "'";
        for (String[] c : new String[][] {{"/api/people", person("Ana")}, {"/api/companies", company("11222333000181")}}) {
            String client = c[1].replace("'LEAD'", "'CLIENT','planDate':'" + today.minusYears(1) + "'").replace("}", old + ",'contactPerson':'Jorge'}");
            send(post(c[0]), me, client).andExpect(status().isCreated());
            send(post(c[0]), me, c[1].replace("11222333000181", "11444777000161").replace("Ana", "Bia")).andExpect(status().isCreated());
            String[][] testCases = {{"ALL", "2"}, {"OVERDUE", "1"}, {"CLIENTS", "1"}, {"LEADS", "1"}};
            for (String[] f : testCases)
                mvc.perform(get(c[0]).param("filter", f[0]).cookie(me)).andExpect(jsonPath("$.total").value(Integer.parseInt(f[1])));
            mvc.perform(get(c[0]).param("filter", "OVERDUE").param("search", "zzz").cookie(me)).andExpect(jsonPath("$.total").value(0));
            mvc.perform(get(c[0]).param("filter", "OUTRO").cookie(me)).andExpect(status().isBadRequest());
        }
        Cookie other = signUp("filtros2@teste.local"); // nobody sees another broker's contacts
        for (String url : new String[] {"/api/people", "/api/companies"})
            for (String f : new String[] {"ALL", "OVERDUE", "CLIENTS", "LEADS"})
                mvc.perform(get(url).param("filter", f).cookie(other)).andExpect(jsonPath("$.total").value(0));
        send(put("/api/reminders"), me, "{'personMonths':5,'companyMonths':3}").andExpect(status().isOk());
        mvc.perform(get("/api/people?filter=OVERDUE").cookie(me)).andExpect(jsonPath("$.total").value(0));
        schedule(me, today).andExpect(jsonPath("$.tasks", hasSize(1))).andExpect(jsonPath("$.tasks[0].contactPerson").value("Jorge"));
    }

    @Test
    void insurerAndPlanShowInListSearchAndSchedule() throws Exception {
        Cookie me = signUp("plano@teste.local");
        String plan = ",'insurer':' Bradesco Saúde ','plan':'Top Nacional','lastContact':'" + today.minusMonths(5) + "'}";
        String url = "/api/people/" + id(send(post("/api/people"), me, person("Com Plano").replace("}", plan)).andExpect(status().isCreated()));
        send(post("/api/companies"), me, company("11222333000181").replace("}", plan)).andExpect(status().isCreated());
        send(post("/api/people"), me, person("Sem Plano")).andExpect(status().isCreated());
        for (String list : new String[] {"/api/people", "/api/companies"})
            mvc.perform(get(list + "?search=bradesco").cookie(me)).andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.items[0].insurer").value("Bradesco Saúde")).andExpect(jsonPath("$.items[0].plan").value("Top Nacional"));
        schedule(me, today).andExpect(jsonPath("$.tasks[0].insurer").value("Bradesco Saúde")).andExpect(jsonPath("$.tasks[1].plan").value("Top Nacional"));
        send(put(url), me, person("Com Plano")).andExpect(jsonPath("$.insurer").isEmpty());
        send(put(url), me, person("Com Plano").replace("}", ",'insurer':'" + "x".repeat(81) + "'}")).andExpect(jsonPath("$.fields.insurer").exists());
    }

    @Test
    void notesAreOptionalAndKeepLineBreaks() throws Exception {
        Cookie me = signUp("observacao@teste.local");
        String[][] contacts = {{"/api/people", person("Com Observação")}, {"/api/companies", company("11222333000181")}};
        for (String[] c : contacts) {
            String url = c[0] + "/" + id(send(post(c[0]), me, c[1].replace("}", ",'notes':' Prefere manhã\\nLigar no RH '}")).andExpect(status().isCreated()));
            mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$.notes").value("Prefere manhã\nLigar no RH"));
            send(put(url), me, c[1].replace("}", ",'notes':'" + "ã".repeat(1000) + "'}")).andExpect(status().isOk());
            send(put(url), me, c[1].replace("}", ",'notes':'" + "x".repeat(1001) + "'}")).andExpect(jsonPath("$.fields.notes").value("Use até 1000 caracteres."));
            mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$.notes").value("ã".repeat(1000)));
            send(put(url), me, c[1].replace("}", ",'notes':'  '}")).andExpect(jsonPath("$.notes").isEmpty());
        }
    }

    @Test
    void birthdayWithYearShowsAgeAndIsCongratulatedOnce() throws Exception {
        Cookie me = signUp("idade@teste.local");
        String dayMonth = "%02d/%02d".formatted(today.getDayOfMonth(), today.getMonthValue());
        String url = "/api/people/" + id(send(post("/api/people"), me, person("Ana").replace("}", ",'birthDate':'" + dayMonth + "'}")));
        schedule(me, today).andExpect(jsonPath("$.tasks[0].age").isEmpty());
        String withYear = person("Ana").replace("}", ",'birthDate':'" + dayMonth + "/1980'}");
        send(put(url), me, withYear).andExpect(jsonPath("$.birthDate").value(dayMonth + "/1980"));
        schedule(me, today).andExpect(jsonPath("$.tasks[0].age").value(today.getYear() - 1980));
        send(put(url), me, person("Ana").replace("}", ",'birthDate':'" + dayMonth + "'}"));
        send(put(url + "/congratulations"), me, "{}").andExpect(status().isNoContent());
        send(put(url), me, withYear).andExpect(status().isOk()); // adding the year does not bring the congratulations task back
        schedule(me, today).andExpect(jsonPath("$.tasks", hasSize(0)));
    }

    private Cookie signUp(String email) throws Exception {
        return send(post("/api/auth/register"), null, "{'name':'Teste','email':'" + email + "','password':'segredo-123'}")
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions send(MockHttpServletRequestBuilder req, Cookie session, String json) throws Exception {
        if (session != null) req.cookie(session);
        return mvc.perform(req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }

    private ResultActions schedule(Cookie session, LocalDate day) throws Exception {
        return mvc.perform(get("/api/schedule").param("from", day.toString()).param("to", day.toString()).cookie(session)).andExpect(status().isOk());
    }

    private static String id(ResultActions r) throws Exception { return id(r, "$.id"); }

    private static String id(ResultActions r, String path) throws Exception {
        return JsonPath.read(r.andReturn().getResponse().getContentAsString(), path).toString();
    }

    private static String person(String name) { return "{'name':'" + name + "','phone':'21900000001','status':'LEAD'}"; }

    private static String company(String cnpj) { return "{'tradeName':'Empresa','cnpj':'" + cnpj + "','status':'LEAD'}"; }
}
