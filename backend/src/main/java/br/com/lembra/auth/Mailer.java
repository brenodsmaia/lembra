package br.com.lembra.auth;

import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.util.Date;
import java.util.Properties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Sends plain text through any SMTP server; off while no server is set.
 * It is not Spring's JavaMailSender because that one joins /actuator/health, and a mail server that is down would restart the site.
 */
@Component
class Mailer {
    private final String user;
    private final String password;
    private final InternetAddress from;
    private final Session session;

    Mailer(@Value("${lembra.mail.host}") String host, @Value("${lembra.mail.port}") int port, @Value("${lembra.mail.user}") String user,
           @Value("${lembra.mail.password}") String password, @Value("${lembra.mail.from}") String from,
           @Value("${lembra.mail.require-tls}") boolean requireTls) {
        this.user = user.strip();
        this.password = password.strip();
        if (host.isBlank()) {
            this.from = null;
            this.session = null;
            return;
        }
        try {
            this.from = address(from.strip());
            this.from.setPersonal("Lembra", "UTF-8");
        } catch (AddressException | UnsupportedEncodingException e) {
            throw new IllegalStateException("SMTP_HOST is set, so MAIL_FROM must be the email address that sends the messages.");
        }
        var settings = new Properties();
        settings.put("mail.smtp.host", host.strip());
        settings.put("mail.smtp.port", port);
        settings.put("mail.smtp.auth", !this.user.isEmpty());
        settings.put("mail.smtp.connectiontimeout", 10_000); // without these three, a silent server would hold the queue forever
        settings.put("mail.smtp.timeout", 10_000);
        settings.put("mail.smtp.writetimeout", 10_000);
        settings.put("mail.smtp.ssl.enable", port == 465); // on 465 the encryption comes first; on the others, STARTTLS turns it on
        settings.put("mail.smtp.ssl.checkserveridentity", true);
        settings.put("mail.smtp.starttls.enable", true);
        settings.put("mail.smtp.starttls.required", requireTls);
        settings.put("mail.from", this.from.getAddress()); // otherwise the Message-ID would show the server's internal name
        this.session = Session.getInstance(settings);
    }

    boolean enabled() { return session != null; }

    void send(String to, String subject, String text) throws MessagingException {
        var message = new MimeMessage(session);
        message.setFrom(from);
        message.setRecipient(Message.RecipientType.TO, address(to));
        message.setSubject(subject, "UTF-8");
        message.setText(text, "UTF-8");
        message.setSentDate(new Date());
        message.setHeader("Auto-Submitted", "auto-generated"); // no vacation replies
        if (user.isEmpty()) Transport.send(message);
        else Transport.send(message, user, password);
    }

    /** Exactly one address. A line break could add headers, such as more recipients. */
    static InternetAddress address(String text) throws AddressException {
        if (text.chars().anyMatch(Character::isISOControl)) throw new AddressException("Control character");
        return new InternetAddress(text, true);
    }
}
