package br.com.crmcorretor.acesso;

import br.com.crmcorretor.comum.RegraException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Criar conta, entrar e saber quem está logado. Sair é tratado em SegurancaConfig. */
@RestController
@RequestMapping("/api/acesso")
class AcessoController {
    record NovaConta(
            @NotBlank(message = "Informe seu nome.") @Size(max = 120, message = "Use até 120 caracteres.") String nome,
            @NotBlank(message = "Informe seu e-mail.") @Email(message = "E-mail inválido.") @Size(max = 180, message = "Use até 180 caracteres.") String email,
            @NotBlank(message = "Crie uma senha.") @Size(min = 8, message = "Use pelo menos 8 caracteres.") String senha) {}

    record Entrada(@NotBlank(message = "Informe seu e-mail.") @Size(max = 180, message = "Use até 180 caracteres.") String email,
                   @NotBlank(message = "Informe sua senha.") String senha) {}

    private final CorretorRepository corretores;
    private final PasswordEncoder senhas;
    private final LimiteDeTentativas limite;
    private final HttpSessionSecurityContextRepository sessao = new HttpSessionSecurityContextRepository();
    private final String hashFalso;

    AcessoController(CorretorRepository corretores, PasswordEncoder senhas, LimiteDeTentativas limite) {
        this.corretores = corretores;
        this.senhas = senhas;
        this.limite = limite;
        this.hashFalso = senhas.encode("sem-conta");
    }

    @GetMapping("/eu")
    CorretorLogado eu(@AuthenticationPrincipal CorretorLogado corretor) { return corretor; }

    @PostMapping("/cadastro")
    @ResponseStatus(HttpStatus.CREATED)
    CorretorLogado cadastrar(@Valid @RequestBody NovaConta dados, HttpServletRequest req, HttpServletResponse res) {
        if (dados.senha.getBytes(StandardCharsets.UTF_8).length > 72) // limite do BCrypt
            throw new RegraException("senha", "Use uma senha menor.");
        String email = normalizar(dados.email);
        // Conferir antes evita um erro no banco, que gravaria o e-mail no log do PostgreSQL.
        if (corretores.existsByEmail(email)) throw new RegraException("email", "Já existe uma conta com este e-mail.");
        try {
            return iniciarSessao(corretores.saveAndFlush(new Corretor(dados.nome.trim(), email, senhas.encode(dados.senha))), req, res);
        } catch (DataIntegrityViolationException e) {
            throw new RegraException("email", "Já existe uma conta com este e-mail.");
        }
    }

    @PostMapping("/entrar")
    CorretorLogado entrar(@Valid @RequestBody Entrada dados, HttpServletRequest req, HttpServletResponse res) {
        String email = normalizar(dados.email);
        if (!limite.liberado(email))
            throw new RegraException("senha", "Muitas tentativas. Tente de novo em 15 minutos.");
        Optional<Corretor> corretor = corretores.findByEmail(email);
        // Confere a senha mesmo sem conta, para o tempo de resposta não revelar quais e-mails existem.
        boolean confere = senhas.matches(dados.senha, corretor.map(c -> c.senhaHash).orElse(hashFalso));
        if (corretor.isEmpty() || !confere) {
            throw new RegraException("senha", "E-mail ou senha incorretos.");
        }
        limite.acertou(email);
        return iniciarSessao(corretor.get(), req, res);
    }

    private CorretorLogado iniciarSessao(Corretor c, HttpServletRequest req, HttpServletResponse res) {
        if (req.getSession(false) != null) req.changeSessionId(); // evita fixação de sessão
        var logado = new CorretorLogado(c.id, c.nome, c.email);
        SecurityContext contexto = SecurityContextHolder.createEmptyContext();
        contexto.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(logado, null, List.of()));
        SecurityContextHolder.setContext(contexto);
        sessao.saveContext(contexto, req, res);
        return logado;
    }

    private static String normalizar(String email) { return email.trim().toLowerCase(Locale.ROOT); }
}
