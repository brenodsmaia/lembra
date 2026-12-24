package br.com.lembra.auth;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.lembra.security.TooManyAttemptsException;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

class AttemptCounterTest {
    private final AtomicLong now = new AtomicLong(System.currentTimeMillis());
    private final AttemptCounter counter = new AttemptCounter("test", 3, now::get);

    @Test
    void blocksAfterTheLimitAndFreesAfterTheWindow() {
        for (int i = 0; i < 3; i++) assertThat(allowed("a")).isTrue();
        now.addAndGet(Duration.ofMinutes(14).toMillis());
        assertThat(allowed("a")).isFalse();
        assertThat(allowed("b")).isTrue();
        now.addAndGet(Duration.ofMinutes(1).toMillis()); // blocked attempts do not extend the block
        assertThat(allowed("a")).isTrue();
    }

    @Test
    void legitimateAttemptsDoNotCount() {
        for (int i = 0; i < 50; i++) {
            assertThat(allowed("a")).isTrue();
            counter.forgive("a");
        }
    }

    /** With a cache that evicts, a flood of other keys would erase the block. */
    @Test
    void aFloodOfOtherKeysDoesNotUnblock() {
        for (int i = 0; i < 4; i++) allowed("victim");
        for (int i = 0; i < 300_000; i++) allowed("flood" + i);
        assertThat(allowed("victim")).isFalse();
    }

    @Test
    void concurrentAttemptsRespectTheLimitExactly() {
        var big = new AttemptCounter("test", 500, now::get);
        var passed = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(16)) {
            for (int i = 0; i < 5000; i++) executor.submit(() -> {
                big.attempt("a");
                passed.incrementAndGet();
            });
        }
        assertThat(passed).hasValue(500);
    }

    @Test
    void ipv6NetworkCountsAsOneAddress() {
        assertThat(ClientAddress.group("2001:db8:1:2:aaaa::1")).isEqualTo(ClientAddress.group("2001:db8:1:2:bbbb:cccc::9"))
                .isNotEqualTo(ClientAddress.group("2001:db8:1:3::1"));
        assertThat(ClientAddress.group("::ffff:203.0.113.7")).isEqualTo(ClientAddress.group("203.0.113.7")).isEqualTo("203.0.113.7");
        assertThat(ClientAddress.group("not:an:address")).isEqualTo("not:an:address");
    }

    private boolean allowed(String key) {
        try {
            counter.attempt(key);
            return true;
        } catch (TooManyAttemptsException e) {
            return false;
        }
    }
}
