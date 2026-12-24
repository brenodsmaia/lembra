package br.com.lembra.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Attacks on login and sign-up, with the real limits. Each test uses its own addresses, because the counters are shared. */
@SpringBootTest(properties = "lembra.sign-up.invite-code=" + AbuseLimitsTest.CODE)
@AutoConfigureMockMvc
@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
class AbuseLimitsTest {
    static final String CODE = "convite-de-teste";

    @Container
    @ServiceConnection
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired
    MockMvc mvc;

    @Test
    void attackerDoesNotLockTheOwnerOut(CapturedOutput log) throws Exception {
        signUp("dona@teste.local", CODE, "10.1.0.1").andExpect(status().isCreated());
        for (int i = 0; i < 10; i++) login("dona@teste.local", "errada", "10.1.0.2").andExpect(status().isBadRequest());
        for (int i = 0; i < 200; i++) login("dona@teste.local", "errada", "10.1.0.2").andExpect(status().isTooManyRequests());
        login("dona@teste.local", "segredo-123", "10.1.0.2").andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value("Muitas tentativas. Tente de novo em 15 minutos.")).andExpect(jsonPath("$.fields").isEmpty());
        login("dona@teste.local", "segredo-123", "10.1.0.1").andExpect(status().isOk());
        assertThat(log.getAll()).containsOnlyOnce("attempts of login to one account from one address")
                .doesNotContain("dona@teste.local").doesNotContain("10.1.0.2").doesNotContain("segredo-123");
    }

    @Test
    void sprayingManyAccountsFromOneAddressIsBlocked() throws Exception {
        signUp("alvo@teste.local", CODE, "10.2.0.1").andExpect(status().isCreated());
        for (int i = 0; i < 100; i++) login("pessoa" + i + "@teste.local", "Senha123", "10.2.0.2").andExpect(status().isBadRequest());
        login("alvo@teste.local", "segredo-123", "10.2.0.2").andExpect(status().isTooManyRequests());
        login("alvo@teste.local", "segredo-123", "10.2.0.3").andExpect(status().isOk());
    }

    @Test
    void guessingOneAccountFromManyAddressesIsBlocked() throws Exception {
        for (int i = 0; i < 100; i++) login("espalhado@teste.local", "errada", "10.3.0." + i).andExpect(status().isBadRequest());
        login("espalhado@teste.local", "errada", "10.3.1.1").andExpect(status().isTooManyRequests());
    }

    /** Many brokers behind the same office or mobile carrier address. */
    @Test
    void successfulLoginsDoNotUseUpTheSharedAddress() throws Exception {
        for (String email : new String[] {"a@escritorio.local", "b@escritorio.local"}) {
            signUp(email, CODE, "10.4.0.1").andExpect(status().isCreated());
            for (int i = 0; i < 60; i++) login(email, "segredo-123", "10.4.0.1").andExpect(status().isOk());
        }
    }

    @Test
    void signUpNeedsTheCodeAndDoesNotRevealEmailsWithoutIt() throws Exception {
        mvc.perform(get("/api/auth/options")).andExpect(status().isOk()).andExpect(jsonPath("$.inviteRequired").value(true));
        signUp("existe@teste.local", " " + CODE + "\\n", "10.5.0.1").andExpect(status().isCreated()); // pasted with spaces around it
        for (String email : new String[] {"existe@teste.local", "novo@teste.local"}) {
            signUp(email, "errado", "10.5.0.2").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fields.inviteCode").value("Código de convite incorreto.")).andExpect(jsonPath("$.fields.email").doesNotExist());
            signUp(email, "", "10.5.0.2").andExpect(jsonPath("$.fields.inviteCode").value("Informe o código de convite."));
        }
        send("/api/auth/register", "{'name':'X','email':'novo@teste.local','password':'segredo-123'}", "10.5.0.2")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.inviteCode").exists());
        signUp("existe@teste.local", CODE, "10.5.0.3").andExpect(jsonPath("$.fields.email").exists());
    }

    @Test
    void guessingTheCodeIsBlockedEvenWhenTheRightOneComesLater(CapturedOutput log) throws Exception {
        for (int i = 0; i < 20; i++) signUp("x@teste.local", "palpite" + i, "2001:db8::" + i).andExpect(status().isBadRequest());
        signUp("x@teste.local", CODE, "2001:db8::ffff").andExpect(status().isTooManyRequests()); // another address of the same IPv6 network
        signUp("x@teste.local", CODE, "2001:db8:0:1::1").andExpect(status().isCreated());
        assertThat(log.getAll()).contains("attempts of sign-up from one address").doesNotContain("palpite").doesNotContain(CODE);
    }

    private ResultActions signUp(String email, String code, String address) throws Exception {
        return send("/api/auth/register", "{'name':'T','email':'" + email + "','password':'segredo-123','inviteCode':'" + code + "'}", address);
    }

    private ResultActions login(String email, String password, String address) throws Exception {
        return send("/api/auth/login", "{'email':'" + email + "','password':'" + password + "'}", address);
    }

    private ResultActions send(String url, String json, String address) throws Exception {
        return mvc.perform(post(url).with(csrf()).with(r -> { r.setRemoteAddr(address); return r; })
                .contentType(MediaType.APPLICATION_JSON).content(json.replace('\'', '"')));
    }
}
