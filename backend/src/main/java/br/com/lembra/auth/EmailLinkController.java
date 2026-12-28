package br.com.lembra.auth;

import br.com.lembra.auth.AccountTokens.Purpose;
import br.com.lembra.common.RuleException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Forgotten password (without login) and email confirmation (with login). Links already sent keep working if email is turned off. */
@RestController
@RequestMapping("/api/auth")
class EmailLinkController {
    record ForgotRequest(
            @NotBlank(message = "Informe seu e-mail.") @Email(message = "E-mail inválido.") @Size(max = 180, message = "Use até 180 caracteres.") String email) {}

    record ResetRequest(String token, @NewPassword String password) {}

    record ConfirmRequest(String token) {}

    record ResendRequest(@NotNull(message = "Recarregue a página e tente de novo.") Long brokerId) {}

    private final AccountEmails emails;
    private final AccountTokens tokens;
    private final EmailLinkThrottle throttle;
    private final LoginThrottle loginThrottle;
    private final BrokerSessions sessions;
    private final PasswordEncoder passwordEncoder;
    private final JdbcClient db;
    private final TransactionTemplate transaction;

    EmailLinkController(AccountEmails emails, AccountTokens tokens, EmailLinkThrottle throttle, LoginThrottle loginThrottle,
                        BrokerSessions sessions, PasswordEncoder passwordEncoder, JdbcClient db, TransactionTemplate transaction) {
        this.emails = emails;
        this.tokens = tokens;
        this.throttle = throttle;
        this.loginThrottle = loginThrottle;
        this.sessions = sessions;
        this.passwordEncoder = passwordEncoder;
        this.db = db;
        this.transaction = transaction;
    }

    /** The answer is the same with or without an account, confirmed or not. */
    @PostMapping("/password/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void forgot(@Valid @RequestBody ForgotRequest data, HttpServletRequest req) {
        String email = Broker.normalizeEmail(data.email);
        throttle.request(email, ClientAddress.of(req));
        emails.sendPasswordLink(email);
    }

    @PostMapping("/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@Valid @RequestBody ResetRequest data, HttpServletRequest req) {
        String address = ClientAddress.of(req);
        throttle.use(address);
        Long id = tokens.owner(data.token, Purpose.PASSWORD).orElseThrow(EmailLinkController::passwordLinkRefused);
        String hash = passwordEncoder.encode(data.password); // slow, so it stays out of the transaction
        String email = transaction.execute(t -> {
            if (!tokens.consume(data.token, Purpose.PASSWORD, id)) throw passwordLinkRefused();
            tokens.deleteAll(id);
            String changed = db.sql("update broker set password_hash = :hash where id = :id returning email")
                    .param("hash", hash).param("id", id).query(String.class).single();
            sessions.endAll(id);
            return changed;
        });
        loginThrottle.passwordChanged(email, address);
    }

    /** The link must belong to who is logged in. Opened in another account, it is refused but not spent. */
    @PostMapping("/email/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void confirm(@AuthenticationPrincipal LoggedInBroker me, @RequestBody ConfirmRequest data, HttpServletRequest req) {
        throttle.use(ClientAddress.of(req));
        transaction.executeWithoutResult(t -> {
            if (!tokens.consume(data.token, Purpose.EMAIL, me.id()))
                throw new RuleException("token", "Não foi possível confirmar com este link. Ele venceu, já foi usado ou é de outra conta.");
            db.sql("update broker set email_confirmed_at = now() where id = :id").param("id", me.id()).update();
        });
    }

    /**
     * Another confirmation link. An email already confirmed gets the same answer and no message.
     * brokerId is the account on the screen; if another tab logged in to a different one, the answer is 401, as in the account deletion.
     */
    @PostMapping("/email/confirmation")
    ResponseEntity<Void> resend(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody ResendRequest data) {
        if (!data.brokerId.equals(me.id())) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        throttle.resend(me.email());
        emails.sendConfirmation(me.id());
        return ResponseEntity.accepted().build();
    }

    private static RuleException passwordLinkRefused() {
        return new RuleException("token", "Este link venceu ou já foi usado. Se você acabou de criar a senha nova, tente entrar com ela.");
    }
}
