package br.com.lembra.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The secrets inside the links sent by email. Each broker has at most one per purpose, so expired ones do not pile up. */
@Component
class AccountTokens {
    enum Purpose {
        PASSWORD(Duration.ofHours(1)), EMAIL(Duration.ofDays(7));

        private final Duration validity;

        Purpose(Duration validity) { this.validity = validity; }
    }

    private final JdbcClient db;
    private final SecureRandom random = new SecureRandom();

    AccountTokens(JdbcClient db) { this.db = db; }

    /** Cancels the earlier link of the same purpose. Hexadecimal, because some mail programs cut a "-" or "_" off the end of a link. */
    String issue(Long brokerId, Purpose purpose) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String secret = HexFormat.of().formatHex(bytes);
        db.sql("""
                insert into account_token (hash, broker_id, purpose, expires_at) values (:hash, :id, :purpose, now() + make_interval(secs => :seconds))
                on conflict (broker_id, purpose) do update set hash = excluded.hash, expires_at = excluded.expires_at""")
                .param("hash", hash(secret)).param("id", brokerId).param("purpose", purpose.name()).param("seconds", purpose.validity.toSeconds()).update();
        return secret;
    }

    Optional<Long> owner(String secret, Purpose purpose) {
        return db.sql("select broker_id from account_token where hash = :hash and purpose = :purpose and expires_at > now()")
                .param("hash", hash(secret)).param("purpose", purpose.name()).query(Long.class).optional();
    }

    /** Spends the link, only if it belongs to this broker. Call it in a transaction; of simultaneous calls, only one gets true. */
    boolean consume(String secret, Purpose purpose, Long brokerId) {
        // Locks the broker first, as the account deletion does. The opposite order could deadlock.
        db.sql("select id from broker where id = :id for update").param("id", brokerId).query(Long.class).optional();
        return db.sql("delete from account_token where hash = :hash and purpose = :purpose and broker_id = :id and expires_at > now()")
                .param("hash", hash(secret)).param("purpose", purpose.name()).param("id", brokerId).update() == 1;
    }

    void deleteAll(Long brokerId) {
        db.sql("delete from account_token where broker_id = :id").param("id", brokerId).update();
    }

    /** Fast on purpose: the secret is random and long, so there is nothing to guess, unlike a password. */
    private static String hash(String secret) {
        try {
            byte[] text = (secret == null ? "" : secret).getBytes(StandardCharsets.UTF_8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Java has SHA-256
        }
    }
}
