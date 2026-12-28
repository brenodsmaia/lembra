package br.com.lembra.auth;

import br.com.lembra.security.TooManyAttemptsException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Limits who asks for links, so nobody floods a mailbox or uses up the email service, and who tries them, because each new password
 * is slow to store on purpose. Requests without login count what was typed, before looking for the account, so reaching a limit reveals nothing.
 * Each way of asking has its own count per email, so strangers cannot use up the owner's.
 */
@Component
class EmailLinkThrottle {
    private final AttemptCounter byAddress;
    private final AttemptCounter byEmailAndAddress;
    private final AttemptCounter byEmail;
    private final AttemptCounter resendsByEmail;
    private final AttemptCounter signUpsByEmail;
    private final AttemptCounter sent;
    private final AttemptCounter usesByAddress;

    EmailLinkThrottle(@Value("${lembra.email-links.requests-per-email-and-address}") int perEmailAndAddress,
                      @Value("${lembra.email-links.requests-per-address}") int perAddress,
                      @Value("${lembra.email-links.requests-per-email}") int perEmail,
                      @Value("${lembra.email-links.resends-per-email}") int resendsPerEmail,
                      @Value("${lembra.email-links.sign-ups-per-email}") int signUpsPerEmail,
                      @Value("${lembra.email-links.sent-total}") int sentTotal,
                      @Value("${lembra.email-links.uses-per-address}") int usesPerAddress) {
        byAddress = new AttemptCounter("email links asked from one address", perAddress, System::currentTimeMillis);
        byEmailAndAddress = new AttemptCounter("email links for one account from one address", perEmailAndAddress, System::currentTimeMillis);
        byEmail = new AttemptCounter("email links for one account from many addresses", perEmail, System::currentTimeMillis);
        resendsByEmail = new AttemptCounter("confirmation links asked by one account", resendsPerEmail, System::currentTimeMillis);
        signUpsByEmail = new AttemptCounter("sign-up emails to one address", signUpsPerEmail, System::currentTimeMillis);
        sent = new AttemptCounter("emails sent to everyone", sentTotal, System::currentTimeMillis);
        usesByAddress = new AttemptCounter("email links opened from one address", usesPerAddress, System::currentTimeMillis);
    }

    /** From the narrowest to the widest, so one address alone cannot reach the limits that affect other people. */
    void request(String email, String address) {
        byAddress.attempt(address);
        byEmailAndAddress.attempt(email + " " + address);
        byEmail.attempt(email);
    }

    /** Asked with login. */
    void resend(String email) { resendsByEmail.attempt(email); }

    /** False: create the account without the email. Deleting and creating it again would otherwise flood the mailbox. */
    boolean allowsSignUpEmail(String email) {
        try {
            signUpsByEmail.attempt(email);
            return true;
        } catch (TooManyAttemptsException e) {
            return false;
        }
    }

    /** Call it only for an email about to leave: counting requests would let invented addresses stop the emails of everyone. */
    void send() { sent.attempt(""); }

    void use(String address) { usesByAddress.attempt(address); }
}
