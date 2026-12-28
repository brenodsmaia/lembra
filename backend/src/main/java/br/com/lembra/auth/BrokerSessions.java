package br.com.lembra.auth;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The saved logins of a broker, on every device. */
@Component
class BrokerSessions {
    private final JdbcClient db;

    BrokerSessions(JdbcClient db) { this.db = db; }

    /** Joins the caller's transaction. Spring Session stores LoggedInBroker.getName(), the id, as principal_name. */
    void endAll(Long brokerId) {
        db.sql("delete from spring_session where principal_name = :id").param("id", brokerId.toString()).update();
    }

    /**
     * Call it after saving a login: false if the password changed or the account was deleted while the login was running.
     * The lock waits for a change in progress, whose endAll may have run before the session existed; a later change will see the session.
     */
    boolean stillValid(Broker broker) {
        return db.sql("select id from broker where id = :id and password_hash = :hash for share")
                .param("id", broker.id).param("hash", broker.passwordHash).query(Long.class).optional().isPresent();
    }
}
