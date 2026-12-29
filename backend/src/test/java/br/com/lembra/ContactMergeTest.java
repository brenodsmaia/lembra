package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.lembra.common.CalendarRules;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.json.JsonMapper;

/** Saving a form that was open while the record changed elsewhere: only what the form changed is applied. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@DirtiesContext // closes the application with its database, so no scheduled task keeps trying to reach it
class ContactMergeTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper mapper;

    private final LocalDate today = CalendarRules.today();

    @Test
    void changesToDifferentFieldsAreBothKeptInAnyOrder() throws Exception {
        Cookie me = signUp("campos@teste.local");
        for (Form form : forms()) {
            for (boolean phoneFirst : new boolean[] {true, false}) {
                Map<String, Object> opened = form.values("notes", "Antes");
                String url = create(me, form, opened);
                List<Map<String, Object>> saves = List.of(with(opened, form.phone, "21911112222"), with(opened, "notes", "Depois"));
                save(url, me, opened, saves.get(phoneFirst ? 0 : 1)).andExpect(status().isOk());
                save(url, me, opened, saves.get(phoneFirst ? 1 : 0)).andExpect(status().isOk())
                        .andExpect(jsonPath("$." + form.phone).value("21911112222")).andExpect(jsonPath("$.notes").value("Depois"))
                        .andExpect(jsonPath("$.base").doesNotExist());
                mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$." + form.phone).value("21911112222"))
                        .andExpect(jsonPath("$.notes").value("Depois"));
                send(delete(url), me, "{}").andExpect(status().isNoContent());
            }
        }
    }

    @Test
    void savingAnOldFormKeepsTheContactLoggedElsewhere() throws Exception {
        Cookie me = signUp("faleihoje@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("lastContact", today.minusDays(20).toString());
            String url = create(me, form, opened);
            send(put(url + "/last-contact"), me, "{'date':'" + today + "'}").andExpect(status().isOk());
            save(url, me, opened, with(opened, "notes", "Ligar no RH")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.lastContact").value(today.toString())).andExpect(jsonPath("$.notes").value("Ligar no RH"));
        }
    }

    @Test
    void sameFieldWithDifferentValuesIsAConflictAndNothingIsSaved() throws Exception {
        Cookie me = signUp("conflito@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values();
            String url = create(me, form, opened);
            save(url, me, opened, with(opened, "notes", "Ligar no RH", form.name, "Nome de B")).andExpect(status().isOk());
            // The phone does not clash, but nothing may be saved.
            save(url, me, opened, with(opened, "notes", "Prefere manhã", form.name, "Nome de A", form.phone, "21933334444"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Este cadastro foi alterado em outra tela."))
                    .andExpect(jsonPath("$.fields.notes").value("Este campo foi alterado em outra tela."))
                    .andExpect(jsonPath("$.fields['" + form.name + "']").value("Este campo foi alterado em outra tela."))
                    .andExpect(jsonPath("$.fields.length()").value(2))
                    .andExpect(jsonPath("$.current.id").isNumber()).andExpect(jsonPath("$.current.notes").value("Ligar no RH"))
                    .andExpect(jsonPath("$.current.nextContact").exists()).andExpect(jsonPath("$.current.base").doesNotExist());
            mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$.notes").value("Ligar no RH"))
                    .andExpect(jsonPath("$." + form.name).value("Nome de B")).andExpect(jsonPath("$." + form.phone).value("21900000001"));
        }
    }

    @Test
    void everyFieldOfTheFormCanClash() throws Exception {
        Cookie me = signUp("todos@teste.local");
        String[][] personFields = {{"name", "A", "B"}, {"phone", "21911110000", "21922220000"}, {"phone2", "21911110000", "21922220000"}};
        String[][] companyFields = {{"tradeName", "A", "B"}, {"cnpj", "11444777000161", "11222333000262"},
                {"decisionMakerPhone", "21911110000", "21922220000"}, {"hrPhone", "21911110000", "21922220000"},
                {"contactPhone", "21911110000", "21922220000"}, {"contactPerson", "A", "B"}};
        String[][] shared = {{"birthDate", "01/02", "03/04"}, {"insurer", "A", "B"}, {"plan", "A", "B"}, {"notes", "A", "B"},
                {"lastContact", today.minusDays(1).toString(), today.minusDays(2).toString()}};
        for (Form form : forms()) {
            List<String[]> fields = new ArrayList<>(List.of(form.name.equals("name") ? personFields : companyFields));
            fields.addAll(List.of(shared));
            for (String[] f : fields) {
                Map<String, Object> opened = form.values();
                String url = create(me, form, opened);
                save(url, me, opened, with(opened, f[0], f[1])).andExpect(status().isOk());
                save(url, me, opened, with(opened, f[0], f[2])).andExpect(status().isConflict())
                        .andExpect(jsonPath("$.fields.length()").value(1)).andExpect(jsonPath("$.fields['" + f[0] + "']").exists());
                send(delete(url), me, "{}").andExpect(status().isNoContent());
            }
        }
    }

    @Test
    void sameValueSavedTwiceIsNotAConflict() throws Exception {
        Cookie me = signUp("repetido@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("lastContact", today.minusDays(20).toString());
            String url = create(me, form, opened);
            Map<String, Object> sent = with(opened, "notes", "Ligar no RH", form.phone, "21955556666", "status", "CLIENT",
                    "planDate", today.minusDays(3).toString());
            save(url, me, opened, sent).andExpect(status().isOk());
            save(url, me, opened, sent).andExpect(status().isOk()).andExpect(jsonPath("$.notes").value("Ligar no RH"));
            // An erased last contact becomes the plan date or today; repeating that save is not a conflict either.
            Map<String, Object> saved = sent;
            Map<String, Object> erased = with(saved, "lastContact", null);
            save(url, me, saved, erased).andExpect(status().isOk()).andExpect(jsonPath("$.lastContact").value(today.minusDays(3).toString()));
            save(url, me, saved, erased).andExpect(status().isOk()).andExpect(jsonPath("$.lastContact").value(today.minusDays(3).toString()));
        }
    }

    @Test
    void erasingAFieldIsAChangeAndEmptyMeansTheSame() throws Exception {
        Cookie me = signUp("vazio@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("notes", "Antes", "insurer", "Amil", "plan", null);
            String url = create(me, form, opened);
            save(url, me, opened, with(opened, "notes", "  ", "plan", "   ")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.notes").isEmpty()).andExpect(jsonPath("$.plan").isEmpty());
            // An old form that did not touch the erased field does not bring it back.
            save(url, me, opened, with(opened, "insurer", "")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.notes").isEmpty()).andExpect(jsonPath("$.insurer").isEmpty());
            // Empty, spaces and null are the same: erasing again is no conflict, writing over it is.
            save(url, me, opened, with(opened, "notes", null)).andExpect(status().isOk());
            save(url, me, opened, with(opened, "notes", "Outra")).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.fields.notes").exists());
        }
    }

    @Test
    void formattingAloneIsNotAChange() throws Exception {
        Cookie me = signUp("formato@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values();
            String url = create(me, form, opened);
            save(url, me, opened, with(opened, form.phone, "21977778888")).andExpect(status().isOk());
            Map<String, Object> formatted = with(opened, form.phone, "(21) 90000-0001", form.name, "  " + opened.get(form.name) + " ");
            if (opened.containsKey("cnpj")) formatted.put("cnpj", "11.222.333/0001-81");
            save(url, me, opened, formatted).andExpect(status().isOk()).andExpect(jsonPath("$." + form.phone).value("21977778888"));
            // The same value in another format as the saved one is no conflict.
            save(url, me, opened, with(opened, form.phone, "(21) 97777-8888")).andExpect(status().isOk());
        }
        Form company = forms().get(1);
        Map<String, Object> opened = company.values();
        String url = create(me, company, opened);
        save(url, me, opened, with(opened, "cnpj", "11444777000161")).andExpect(status().isOk());
        save(url, me, opened, with(opened, "cnpj", "11.444.777/0001-61")).andExpect(status().isOk())
                .andExpect(jsonPath("$.cnpj").value("11444777000161"));
    }

    @Test
    void statusAndPlanDateAreMergedTogether() throws Exception {
        Cookie me = signUp("situacao@teste.local");
        String first = today.minusDays(30).toString(), second = today.minusDays(10).toString();
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("status", "CLIENT", "planDate", first);
            String url = create(me, form, opened);
            save(url, me, opened, with(opened, "status", "LEAD", "planDate", null)).andExpect(status().isOk());
            save(url, me, opened, with(opened, "planDate", second)).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.fields.status").exists()).andExpect(jsonPath("$.fields.planDate").doesNotExist())
                    .andExpect(jsonPath("$.current.status").value("LEAD")).andExpect(jsonPath("$.current.planDate").isEmpty());
            // An untouched pair stays as saved elsewhere.
            save(url, me, opened, with(opened, "notes", "A")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("LEAD")).andExpect(jsonPath("$.planDate").isEmpty());

            // With LEAD the plan date does not count.
            Map<String, Object> lead = form.values();
            String other = create(me, form, lead);
            save(other, me, lead, with(lead, "status", "CLIENT", "planDate", first)).andExpect(status().isOk());
            save(other, me, lead, with(lead, "planDate", second, "notes", "B")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("CLIENT")).andExpect(jsonPath("$.planDate").value(first));
            // The form itself is still checked before conflicts.
            save(other, me, lead, with(lead, "status", "CLIENT", "planDate", null)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fields.planDate").exists());
            save(other, me, lead, with(lead, "lastContact", today.plusDays(2).toString())).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fields.lastContact").exists());
        }
    }

    @Test
    void withoutBaseEverythingIsSavedAndAnIncompleteOneNeverFails() throws Exception {
        Cookie me = signUp("sembase@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("notes", "Antes");
            String url = create(me, form, opened);
            send(put(url), me, json(with(opened, "notes", "Sem base"))).andExpect(status().isOk()).andExpect(jsonPath("$.notes").value("Sem base"));
            send(put(url), me, json(with(opened, "base", null))).andExpect(status().isOk()).andExpect(jsonPath("$.notes").value("Antes"));
            // Missing fields in base count as empty, so filled ones that differ from the saved value clash.
            save(url, me, Map.of(), opened).andExpect(status().isOk());
            save(url, me, Map.of(), with(opened, "notes", "Outra")).andExpect(status().isConflict()).andExpect(jsonPath("$.fields.notes").exists());
            save(url, me, Map.of("notes", "Antes"), with(opened, "notes", "Outra", "status", "LEAD")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.notes").value("Outra"));
            save(url, me, Map.of("status", "OUTRO"), opened).andExpect(status().isBadRequest());
            save(url, me, Map.of("lastContact", "ontem"), opened).andExpect(status().isBadRequest());
            // base is not validated
            save(url, me, with(opened, "notes", "x".repeat(1001), "birthDate", "99/99"), with(opened, "notes", "Outra")).andExpect(status().isOk());
        }
    }

    @Test
    void anotherBrokerGetsNotFoundEvenSendingBase() throws Exception {
        Cookie ana = signUp("dona@teste.local"), rui = signUp("intruso@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("notes", "Segredo");
            String url = create(ana, form, opened);
            for (Map<String, Object> base : List.of(opened, Map.<String, Object>of()))
                save(url, rui, base, with(opened, "notes", "Invasão")).andExpect(status().isNotFound()).andExpect(content().string(""));
            mvc.perform(get(url).cookie(ana)).andExpect(jsonPath("$.notes").value("Segredo"));
        }
    }

    /** The JSON reader limits how deep a body may go. This fails if that limit is raised. */
    @Test
    void baseNestedHundredsOfTimesIsRefused() throws Exception {
        Cookie me = signUp("aninhado@teste.local");
        for (Form form : forms()) {
            Map<String, Object> opened = form.values("notes", "Antes");
            String url = create(me, form, opened);
            // Written by hand: the JSON writer has a depth limit of its own.
            String base = "{'base':".repeat(600) + json(opened) + "}".repeat(600);
            String body = json(with(opened, "notes", "Depois")).replaceFirst("}$", ",'base':" + base + "}");
            assertThat(body.getBytes(StandardCharsets.UTF_8).length).isLessThan(16 * 1024);
            send(put(url), me, body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Não entendi os dados enviados. Confira e tente de novo."));
            mvc.perform(get(url).cookie(me)).andExpect(jsonPath("$.notes").value("Antes"));
        }
    }

    /** One of the two kinds of form, with the field that identifies it and a phone field. */
    private record Form(String url, String name, String phone) {
        Map<String, Object> values(Object... changes) {
            Map<String, Object> values = new LinkedHashMap<>();
            values.put(name, "Ficha");
            if (name.equals("tradeName")) values.put("cnpj", "11222333000181");
            values.put(phone, "21900000001");
            values.put("status", "LEAD");
            return with(values, changes);
        }
    }

    private static List<Form> forms() {
        return List.of(new Form("/api/people", "name", "phone"), new Form("/api/companies", "tradeName", "hrPhone"));
    }

    private static Map<String, Object> with(Map<String, Object> values, Object... changes) {
        Map<String, Object> result = new LinkedHashMap<>(values);
        for (int i = 0; i < changes.length; i += 2) result.put((String) changes[i], changes[i + 1]);
        return result;
    }

    private String json(Map<String, Object> values) { return mapper.writeValueAsString(values).replace('"', '\''); }

    /** Creates the record with today's last contact unless another is given, and fills "opened" with what a form would load. */
    private String create(Cookie me, Form form, Map<String, Object> opened) throws Exception {
        opened.putIfAbsent("lastContact", today.toString());
        return form.url + "/" + id(send(post(form.url), me, json(opened)).andExpect(status().isCreated()));
    }

    private ResultActions save(String url, Cookie me, Map<String, Object> base, Map<String, Object> sent) throws Exception {
        return send(put(url), me, json(with(sent, "base", base)));
    }

    private Cookie signUp(String email) throws Exception {
        return send(post("/api/auth/register"), null, "{'name':'Teste','email':'" + email + "','password':'segredo-123'}")
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("SESSION");
    }

    private ResultActions send(MockHttpServletRequestBuilder req, Cookie session, String json) throws Exception {
        if (session != null) req.cookie(session);
        return mvc.perform(req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }

    private static String id(ResultActions r) throws Exception { return JsonPath.read(r.andReturn().getResponse().getContentAsString(), "$.id").toString(); }
}
