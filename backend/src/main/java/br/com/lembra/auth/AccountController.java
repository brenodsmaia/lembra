package br.com.lembra.auth;

import br.com.lembra.common.RuleException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** What a logged in broker does with their own account. */
@RestController
@RequestMapping("/api/auth/account")
class AccountController {
    record AccountStatus(boolean emailConfirmed, boolean emailEnabled) {}

    record DeletionRequest(@NotNull(message = "Recarregue a página e tente de novo.") Long brokerId,
                           @NotBlank(message = "Informe sua senha.") String password) {}

    private final BrokerRepository brokers;
    private final PasswordEncoder passwordEncoder;
    private final LoginThrottle throttle;
    private final BrokerSessions sessions;
    private final AccountEmails emails;
    private final JdbcClient db;
    private final TransactionTemplate transaction;

    AccountController(BrokerRepository brokers, PasswordEncoder passwordEncoder, LoginThrottle throttle, BrokerSessions sessions,
                      AccountEmails emails, JdbcClient db, TransactionTemplate transaction) {
        this.brokers = brokers;
        this.passwordEncoder = passwordEncoder;
        this.throttle = throttle;
        this.sessions = sessions;
        this.emails = emails;
        this.db = db;
        this.transaction = transaction;
    }

    @GetMapping
    AccountStatus status(@AuthenticationPrincipal LoggedInBroker me) {
        return new AccountStatus(brokers.findById(me.id()).map(b -> b.emailConfirmedAt != null).orElse(false), emails.enabled());
    }

    /**
     * brokerId is the account the screen was opened for. Another tab may have logged in to a different one since then, and that
     * one must not be deleted: the answer is 401, which the frontend treats as an expired session. So a wrong password is a 400.
     */
    @PostMapping("/deletion")
    ResponseEntity<Void> delete(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody DeletionRequest data, Authentication login,
                                HttpServletRequest req, HttpServletResponse res) {
        if (!data.brokerId.equals(me.id())) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        String address = ClientAddress.of(req);
        throttle.attempt(me.email(), address);
        if (!brokers.findById(me.id()).map(b -> passwordEncoder.matches(data.password, b.passwordHash)).orElse(false))
            throw new RuleException("password", "Senha incorreta.");
        throttle.succeeded(me.email(), address);
        transaction.executeWithoutResult(t -> {
            // First, because PhotoReader locks this table before the broker. The opposite order could deadlock.
            db.sql("delete from photo_reading where broker_id = :id").param("id", me.id()).update();
            db.sql("delete from broker where id = :id").param("id", me.id()).update(); // the other tables cascade
            sessions.endAll(me.id());
        });
        // Only after the commit: Spring Session deletes in its own transaction, which would wait forever for the one above.
        new SecurityContextLogoutHandler().logout(req, res, login);
        return ResponseEntity.noContent().build();
    }
}
