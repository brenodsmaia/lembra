package br.com.lembra.auth;

import br.com.lembra.common.RuleException;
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

/** Sign up, log in and see who is logged in. Logging out is handled in SecurityConfig. */
@RestController
@RequestMapping("/api/auth")
class AuthController {
    record SignUpRequest(
            @NotBlank(message = "Informe seu nome.") @Size(max = 120, message = "Use até 120 caracteres.") String name,
            @NotBlank(message = "Informe seu e-mail.") @Email(message = "E-mail inválido.") @Size(max = 180, message = "Use até 180 caracteres.") String email,
            @NotBlank(message = "Crie uma senha.") @Size(min = 8, message = "Use pelo menos 8 caracteres.") String password,
            String inviteCode) {}

    record LoginRequest(@NotBlank(message = "Informe seu e-mail.") @Size(max = 180, message = "Use até 180 caracteres.") String email,
                        @NotBlank(message = "Informe sua senha.") String password) {}

    record SignUpOptions(boolean inviteRequired) {}

    private final BrokerRepository brokers;
    private final PasswordEncoder passwordEncoder;
    private final LoginThrottle throttle;
    private final SignUpGate signUpGate;
    private final HttpSessionSecurityContextRepository session = new HttpSessionSecurityContextRepository();
    private final String dummyHash;

    AuthController(BrokerRepository brokers, PasswordEncoder passwordEncoder, LoginThrottle throttle, SignUpGate signUpGate) {
        this.brokers = brokers;
        this.passwordEncoder = passwordEncoder;
        this.throttle = throttle;
        this.signUpGate = signUpGate;
        this.dummyHash = passwordEncoder.encode("no-account");
    }

    @GetMapping("/me")
    LoggedInBroker me(@AuthenticationPrincipal LoggedInBroker broker) { return broker; }

    @GetMapping("/options")
    SignUpOptions options() { return new SignUpOptions(signUpGate.inviteRequired()); }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    LoggedInBroker register(@Valid @RequestBody SignUpRequest data, HttpServletRequest req, HttpServletResponse res) {
        signUpGate.check(data.inviteCode, ClientAddress.of(req));
        if (data.password.getBytes(StandardCharsets.UTF_8).length > 72) // BCrypt limit
            throw new RuleException("password", "Use uma senha menor.");
        String email = normalize(data.email);
        // Checking first avoids a database error, which would write the email to the PostgreSQL log.
        if (brokers.existsByEmail(email)) throw new RuleException("email", "Já existe uma conta com este e-mail.");
        try {
            return startSession(brokers.saveAndFlush(new Broker(data.name.trim(), email, passwordEncoder.encode(data.password))), req, res);
        } catch (DataIntegrityViolationException e) {
            throw new RuleException("email", "Já existe uma conta com este e-mail.");
        }
    }

    @PostMapping("/login")
    LoggedInBroker login(@Valid @RequestBody LoginRequest data, HttpServletRequest req, HttpServletResponse res) {
        String email = normalize(data.email);
        String address = ClientAddress.of(req);
        throttle.attempt(email, address);
        Optional<Broker> broker = brokers.findByEmail(email);
        // Checks the password even without an account, so response times do not reveal which emails exist.
        boolean passwordMatches = passwordEncoder.matches(data.password, broker.map(b -> b.passwordHash).orElse(dummyHash));
        if (broker.isEmpty() || !passwordMatches) {
            throw new RuleException("password", "E-mail ou senha incorretos.");
        }
        throttle.succeeded(email, address);
        return startSession(broker.get(), req, res);
    }

    private LoggedInBroker startSession(Broker broker, HttpServletRequest req, HttpServletResponse res) {
        if (req.getSession(false) != null) req.changeSessionId(); // prevents session fixation
        var loggedIn = new LoggedInBroker(broker.id, broker.name, broker.email);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(loggedIn, null, List.of()));
        SecurityContextHolder.setContext(context);
        session.saveContext(context, req, res);
        return loggedIn;
    }

    private static String normalize(String email) { return email.trim().toLowerCase(Locale.ROOT); }
}
