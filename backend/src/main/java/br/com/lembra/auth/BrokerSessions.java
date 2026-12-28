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
}
