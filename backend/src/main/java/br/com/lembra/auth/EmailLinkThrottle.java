package br.com.lembra.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Limits who asks for links, so nobody floods a mailbox or uses up the email service, and who tries them, because each new password
 * is slow to store on purpose. Counts what was typed, before looking for the account, so reaching a limit reveals nothing.
 */
@Component
class EmailLinkThrottle {
    private final AttemptCounter byAddress;
    private final AttemptCounter byEmailAndAddress;
    private final AttemptCounter byEmail;
    private final AttemptCounter total;
    private final AttemptCounter usesByAddress;

    EmailLinkThrottle(@Value("${lembra.email-links.requests-per-email-and-address}") int perEmailAndAddress,
                      @Value("${lembra.email-links.requests-per-address}") int perAddress,
                      @Value("${lembra.email-links.requests-per-email}") int perEmail,
                      @Value("${lembra.email-links.requests-total}") int total,
                      @Value("${lembra.email-links.uses-per-address}") int usesPerAddress) {
        byAddress = new AttemptCounter("email links asked from one address", perAddress, System::currentTimeMillis);
        byEmailAndAddress = new AttemptCounter("email links for one account from one address", perEmailAndAddress, System::currentTimeMillis);
        byEmail = new AttemptCounter("email links for one account from many addresses", perEmail, System::currentTimeMillis);
        this.total = new AttemptCounter("email links for everyone", total, System::currentTimeMillis);
        usesByAddress = new AttemptCounter("email links opened from one address", usesPerAddress, System::currentTimeMillis);
    }

    /** From the narrowest to the widest, so one address alone cannot reach the limits that affect other people. */
    void request(String email, String address) {
        byAddress.attempt(address);
        byEmailAndAddress.attempt(email + " " + address);
        byEmail.attempt(email);
        total.attempt("");
    }

    void use(String address) { usesByAddress.attempt(address); }
}
