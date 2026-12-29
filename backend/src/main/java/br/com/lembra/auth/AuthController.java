package br.com.lembra.auth;

import br.com.lembra.common.RuleException;
import br.com.lembra.common.Texts;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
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
            @NotBlank(message = "Informe seu nome.") @Pattern(regexp = Texts.LEFT_AFTER_TRIM, message = "Informe seu nome.")
            @Size(max = 120, message = "Use até 120 caracteres.") String name,
            @NotBlank(message = "Informe seu e-mail.") @Email(message = "E-mail inválido.") @Size(max = 180, message = "Use até 180 caracteres.") String email,
            @NewPassword String password,
            String inviteCode) {}

    record LoginRequest(@NotBlank(message = "Informe seu e-mail.") @Size(max = 180, message = "Use até 180 caracteres.") String email,
                        @NotBlank(message = "Informe sua senha.") String password) {}

    record Options(boolean inviteRequired, boolean emailEnabled) {}

    private final BrokerRepository brokers;
    private final PasswordEncoder passwordEncoder;
    private final LoginThrottle throttle;
    private final SignUpGate signUpGate;
    private final BrokerSessions sessions;
    private final AccountEmails emails;
    private final EmailLinkThrottle emailThrottle;
    private final HttpSessionSecurityContextRepository session = new HttpSessionSecurityContextRepository();
    private final String dummyHash;

    AuthController(BrokerRepository brokers, PasswordEncoder passwordEncoder, LoginThrottle throttle, SignUpGate signUpGate,
                   BrokerSessions sessions, AccountEmails emails, EmailLinkThrottle emailThrottle) {
        this.brokers = brokers;
        this.passwordEncoder = passwordEncoder;
        this.throttle = throttle;
        this.signUpGate = signUpGate;
        this.sessions = sessions;
        this.emails = emails;
        this.emailThrottle = emailThrottle;
        this.dummyHash = passwordEncoder.encode("no-account");
    }

    @GetMapping("/me")
    LoggedInBroker me(@AuthenticationPrincipal LoggedInBroker broker) { return broker; }

    @GetMapping("/options")
    Options options() { return new Options(signUpGate.inviteRequired(), emails.enabled()); }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    LoggedInBroker register(@Valid @RequestBody SignUpRequest data, HttpServletRequest req, HttpServletResponse res) {
        signUpGate.check(data.inviteCode, ClientAddress.of(req));
        String email = Broker.normalizeEmail(data.email);
        // Checking first avoids a database error, which would write the email to the PostgreSQL log.
        if (brokers.existsByEmail(email)) throw new RuleException("email", "Já existe uma conta com este e-mail.");
        try {
            Broker broker = brokers.saveAndFlush(new Broker(data.name.trim(), email, passwordEncoder.encode(data.password)));
            if (emailThrottle.allowsSignUpEmail(email)) emails.sendConfirmation(broker.id);
            return startSession(broker, req, res);
        } catch (DataIntegrityViolationException e) {
            throw new RuleException("email", "Já existe uma conta com este e-mail.");
        }
    }

    @PostMapping("/login")
    LoggedInBroker login(@Valid @RequestBody LoginRequest data, HttpServletRequest req, HttpServletResponse res) {
        String email = Broker.normalizeEmail(data.email);
        String address = ClientAddress.of(req);
        throttle.attempt(email, address);
        Optional<Broker> broker = brokers.findByEmail(email);
        // Checks the password even without an account, so response times do not reveal which emails exist.
        boolean passwordMatches = passwordEncoder.matches(data.password, broker.map(b -> b.passwordHash).orElse(dummyHash));
        if (broker.isEmpty() || !passwordMatches) {
            throw new RuleException("password", "E-mail ou senha incorretos.");
        }
        throttle.succeeded(email, address);
        LoggedInBroker loggedIn = startSession(broker.get(), req, res);
        if (!sessions.stillValid(broker.get())) {
            new SecurityContextLogoutHandler().logout(req, res, null);
            throw new RuleException("password", "E-mail ou senha incorretos.");
        }
        return loggedIn;
    }

    private LoggedInBroker startSession(Broker broker, HttpServletRequest req, HttpServletResponse res) {
        // A new session for every login: it prevents session fixation and starts the login duration again (see SecurityConfig)
        if (req.getSession(false) instanceof HttpSession previous) previous.invalidate();
        var loggedIn = new LoggedInBroker(broker.id, broker.name, broker.email);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(loggedIn, null, List.of()));
        SecurityContextHolder.setContext(context);
        session.saveContext(context, req, res);
        return loggedIn;
    }
}
