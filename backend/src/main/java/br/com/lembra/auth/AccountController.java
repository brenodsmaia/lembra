package br.com.lembra.auth;

import br.com.lembra.common.RuleException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** What a logged in broker does with their own account. */
@RestController
@RequestMapping("/api/auth/account")
class AccountController {
    record DeletionRequest(@NotBlank(message = "Informe sua senha.") String password) {}

    private final BrokerRepository brokers;
    private final PasswordEncoder passwordEncoder;
    private final LoginThrottle throttle;
    private final BrokerSessions sessions;
    private final JdbcClient db;
    private final TransactionTemplate transaction;

    AccountController(BrokerRepository brokers, PasswordEncoder passwordEncoder, LoginThrottle throttle, BrokerSessions sessions,
                      JdbcClient db, TransactionTemplate transaction) {
        this.brokers = brokers;
        this.passwordEncoder = passwordEncoder;
        this.throttle = throttle;
        this.sessions = sessions;
        this.db = db;
        this.transaction = transaction;
    }

    /** A wrong password is a 400, because the frontend treats 401 as an expired session. */
    @PostMapping("/deletion")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody DeletionRequest data, Authentication login,
                HttpServletRequest req, HttpServletResponse res) {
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
    }
}
