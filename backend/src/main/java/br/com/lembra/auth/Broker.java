package br.com.lembra.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.Locale;

@Entity
class Broker {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    String name;
    String email;
    String passwordHash;
    Instant emailConfirmedAt;

    protected Broker() {}

    Broker(String name, String email, String passwordHash) {
        this.name = name;
        this.email = email;
        this.passwordHash = passwordHash;
    }

    static String normalizeEmail(String email) { return email.trim().toLowerCase(Locale.ROOT); }
}
