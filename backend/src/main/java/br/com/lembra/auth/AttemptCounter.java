package br.com.lembra.auth;

import br.com.lembra.security.TooManyAttemptsException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.function.LongSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Allows a number of attempts per key (an email, an address) every 15 minutes. Kept in the memory of the server.
 * The table has a fixed size, so inventing keys can neither grow it nor push other keys out. Two keys may share a slot,
 * which is rare and only makes the limit stricter; the secret salt stops anyone from choosing whose slot to share.
 */
class AttemptCounter {
    private static final Logger log = LoggerFactory.getLogger(AttemptCounter.class);
    private static final int SLOTS = 1 << 16;
    private static final long WINDOW = Duration.ofMinutes(15).toMillis();

    private final String name;
    private final int max;
    private final LongSupplier clock;
    private final int[] counts = new int[SLOTS];
    private final long[] startedAt = new long[SLOTS];
    private final byte[] salt = new byte[16];

    AttemptCounter(String name, int max, LongSupplier clock) {
        this.name = name;
        this.max = max;
        this.clock = clock;
        new SecureRandom().nextBytes(salt);
    }

    /** Counts one attempt. Call it before the check it protects, so simultaneous requests respect the limit too. */
    void attempt(String key) {
        if (isAllowed(slot(key))) return;
        throw new TooManyAttemptsException();
    }

    private synchronized boolean isAllowed(int slot) {
        long now = clock.getAsLong();
        if (now - startedAt[slot] >= WINDOW) {
            startedAt[slot] = now;
            counts[slot] = 0;
        }
        if (counts[slot] > max) return false;
        if (++counts[slot] <= max) return true;
        log.warn("Blocked for up to 15 minutes: more than {} attempts of {}.", max, name); // once per block, and never says who
        return false;
    }

    /** The attempt turned out to be legitimate. */
    void forgive(String key) {
        int slot = slot(key);
        synchronized (this) {
            if (counts[slot] > 0) counts[slot]--;
        }
    }

    void clear(String key) {
        int slot = slot(key);
        synchronized (this) {
            counts[slot] = 0;
        }
    }

    private int slot(String key) {
        try {
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            hash.update(salt);
            return ByteBuffer.wrap(hash.digest(key.getBytes(StandardCharsets.UTF_8))).getInt() & (SLOTS - 1);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Java has SHA-256
        }
    }
}
