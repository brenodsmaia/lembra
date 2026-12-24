package br.com.lembra.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Blocks an email for 15 minutes after 10 wrong passwords. Kept in the memory of each server. */
@Component
class LoginThrottle {
    private static final int MAX_ATTEMPTS = 10;
    private static final Duration WINDOW = Duration.ofMinutes(15);

    private record Failures(int count, Instant since) {
        boolean expired() { return since.plus(WINDOW).isBefore(Instant.now()); }
    }

    private final Map<String, Failures> byEmail = new ConcurrentHashMap<>();

    /** Counts before checking the password, so concurrent requests respect the limit too. */
    boolean allowed(String email) {
        if (byEmail.size() > 10_000) byEmail.values().removeIf(Failures::expired);
        return byEmail.merge(email, new Failures(1, Instant.now()),
                (current, next) -> current.expired() ? next : new Failures(current.count + 1, current.since)).count <= MAX_ATTEMPTS;
    }

    void reset(String email) { byEmail.remove(email); }
}
