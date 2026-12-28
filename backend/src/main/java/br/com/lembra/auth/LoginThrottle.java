package br.com.lembra.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Limits wrong passwords in three ways:
 * - per email and address: stops someone guessing one account's password, without locking its owner out elsewhere;
 * - per address: stops one address trying a common password on many accounts. Higher, because an office or a mobile
 *   carrier puts many people behind one address;
 * - per email: slows down guessing from many addresses. Much higher, because reaching it locks the owner out too.
 */
@Component
class LoginThrottle {
    private final AttemptCounter byAddress;
    private final AttemptCounter byEmailAndAddress;
    private final AttemptCounter byEmail;

    LoginThrottle(@Value("${lembra.login.attempts-per-email-and-address}") int perEmailAndAddress,
                  @Value("${lembra.login.attempts-per-address}") int perAddress,
                  @Value("${lembra.login.attempts-per-email}") int perEmail) {
        byAddress = new AttemptCounter("login from one address", perAddress, System::currentTimeMillis);
        byEmailAndAddress = new AttemptCounter("login to one account from one address", perEmailAndAddress, System::currentTimeMillis);
        byEmail = new AttemptCounter("login to one account from many addresses", perEmail, System::currentTimeMillis);
    }

    /** The order matters: an attempt blocked by one limit does not count for the next, so a single address cannot reach the limit per email. */
    void attempt(String email, String address) {
        byAddress.attempt(address);
        byEmailAndAddress.attempt(email + " " + address);
        byEmail.attempt(email);
    }

    /** Only wrong passwords count, except per email: there, logging in without end is limited too, because each check is slow on purpose. */
    void succeeded(String email, String address) {
        byAddress.forgive(address);
        byEmailAndAddress.forgive(email + " " + address);
    }

    /** Whoever forgot the password probably tried many before asking for a new one, which must work right away. */
    void passwordChanged(String email, String address) { byEmailAndAddress.clear(email + " " + address); }
}
