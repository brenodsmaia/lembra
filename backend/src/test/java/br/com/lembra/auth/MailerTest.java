package br.com.lembra.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class MailerTest {
    private final FakeSmtp smtp = new FakeSmtp();

    private Mailer mailer(String host, String from, boolean requireTls) {
        return new Mailer(host, smtp.port(), "usuario", "senha-do-servidor", from, requireTls);
    }

    /** The fake server has no TLS. Neither the password of the mail server nor the link may travel in the open. */
    @Test
    void sendsNothingWithoutEncryption() {
        assertThatThrownBy(() -> mailer("127.0.0.1", "crm@teste.local", true).send("ana@teste.local", "Assunto", "Texto"))
                .isInstanceOf(MessagingException.class);
        assertThat(smtp.mails).isEmpty();
        assertThat(smtp.commands).isNotEmpty().noneMatch(c -> c.startsWith("AUTH") || c.startsWith("MAIL"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"ana@teste.local\r\nBcc: outra@teste.local", "\"a\nBcc: outra\"@teste.local", "ana@teste.local, outra@teste.local", "ana", ""})
    void refusesAnAddressThatCouldAddHeadersOrRecipients(String to) {
        var mailer = new Mailer("127.0.0.1", smtp.port(), "", "", "crm@teste.local", false);
        assertThatThrownBy(() -> mailer.send(to, "Assunto", "Texto")).isInstanceOf(AddressException.class);
        assertThat(smtp.mails).isEmpty();
    }

    @Test
    void incompleteSettingsAreRefusedAtTheStart() {
        assertThat(mailer(" ", "", true).enabled()).isFalse();
        assertThatThrownBy(() -> mailer("127.0.0.1", "", true)).hasMessageContaining("MAIL_FROM");
        for (String site : new String[] {"", "crm.example.com", "javascript:alert(1)", "https://", "https://crm.example.com/#x"})
            assertThatThrownBy(() -> new AccountEmails(null, null, null, mailer("127.0.0.1", "crm@teste.local", true), site)).as(site).hasMessageContaining("SITE_URL");
    }
}
