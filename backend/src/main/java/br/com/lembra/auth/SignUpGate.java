package br.com.lembra.auth;

import br.com.lembra.common.RuleException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Decides who may create an account: anyone while there is no invite code (local use), otherwise only who has it. */
@Component
class SignUpGate {
    private final String inviteCode;
    private final AttemptCounter byAddress;

    SignUpGate(@Value("${lembra.sign-up.invite-code}") String inviteCode, @Value("${lembra.sign-up.attempts-per-address}") int perAddress) {
        this.inviteCode = inviteCode.strip();
        byAddress = new AttemptCounter("sign-up from one address", perAddress, System::currentTimeMillis);
    }

    boolean inviteRequired() { return !inviteCode.isEmpty(); }

    /** Call it before looking up the email, so only who has the code can find out which emails have an account. */
    void check(String typedCode, String address) {
        byAddress.attempt(address);
        if (!inviteRequired()) return;
        if (typedCode == null || typedCode.isBlank()) throw new RuleException("inviteCode", "Informe o código de convite.");
        // isEqual takes the same time wherever the difference is, so the time does not help to guess the code.
        if (!MessageDigest.isEqual(bytes(typedCode.strip()), bytes(inviteCode)))
            throw new RuleException("inviteCode", "Código de convite incorreto.");
    }

    private static byte[] bytes(String text) { return text.getBytes(StandardCharsets.UTF_8); }
}
