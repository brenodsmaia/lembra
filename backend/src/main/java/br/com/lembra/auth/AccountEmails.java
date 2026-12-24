package br.com.lembra.auth;

import br.com.lembra.auth.AccountTokens.Purpose;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Callable;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The emails with links. Looking the account up and sending happen in the background: the visitor never waits for the mail server,
 * and the response time does not reveal which emails have an account. The secret goes after "#", which browsers do not send to servers.
 */
@Component
class AccountEmails {
    private static final Logger log = LoggerFactory.getLogger(AccountEmails.class);

    private static final String PASSWORD_TEXT = """
            Olá!

            Recebemos um pedido para criar uma senha nova na conta do Lembra que tem este e-mail confirmado.

            Abra este link para escolher a senha:
            {link}

            Ele vale por 1 hora e só pode ser usado uma vez.

            Se não foi você que pediu, ignore este e-mail. Sua senha continua a mesma.

            Não encaminhe este e-mail: quem abrir o link pode trocar sua senha.

            Lembra
            {site}
            """;
    private static final String CONFIRMATION_TEXT = """
            Olá!

            Este e-mail foi usado para criar uma conta no Lembra.

            Se foi você, abra este link, entre na sua conta e toque em Confirmar e-mail:
            {link}

            Ele vale por 7 dias. Sem essa confirmação, você não consegue recuperar a senha se esquecer.

            Se não foi você, ignore este e-mail. O link não funciona sem a senha da conta.

            Lembra
            {site}
            """;

    private final BrokerRepository brokers;
    private final AccountTokens tokens;
    private final EmailLinkThrottle throttle;
    private final Mailer mailer;
    private final String site;
    // Apart, so that while the mail server is slow, a flood of invented addresses does not push real emails out of the queue.
    private final ThreadPoolExecutor lookups = queue("email-lookup");
    private final ThreadPoolExecutor sending = queue("email");

    AccountEmails(BrokerRepository brokers, AccountTokens tokens, EmailLinkThrottle throttle, Mailer mailer, @Value("${lembra.site-url}") String site) {
        this.brokers = brokers;
        this.tokens = tokens;
        this.throttle = throttle;
        this.mailer = mailer;
        this.site = site.strip().replaceAll("/+$", "");
        if (mailer.enabled() && !isAddress(this.site))
            throw new IllegalStateException("SMTP_HOST is set, so SITE_URL must be the address of the site, for example https://crm.example.com");
    }

    boolean enabled() { return mailer.enabled(); }

    /** Only a confirmed email gets it: a mistyped one belongs to a stranger, who must not reach the clients' data. */
    void sendPasswordLink(String email) {
        inBackground(lookups, () -> {
            if (confirmed(email).isEmpty()) return null;
            inBackground(sending, () -> {
                var broker = confirmed(email); // again, because the account may have changed while waiting
                if (broker.isPresent()) send(broker.get(), Purpose.PASSWORD, "Crie uma senha nova no Lembra", PASSWORD_TEXT, "/nova-senha#");
                return null;
            });
            return null;
        });
    }

    private Optional<Broker> confirmed(String email) { return brokers.findByEmail(email).filter(b -> b.emailConfirmedAt != null); }

    void sendConfirmation(Long brokerId) {
        inBackground(sending, () -> {
            var broker = brokers.findById(brokerId).filter(b -> b.emailConfirmedAt == null);
            if (broker.isPresent()) send(broker.get(), Purpose.EMAIL, "Confirme seu e-mail no Lembra", CONFIRMATION_TEXT, "/confirmar-email#");
            return null;
        });
    }

    private void send(Broker broker, Purpose purpose, String subject, String text, String page) throws Exception {
        throttle.send();
        String link = site + page + tokens.issue(broker.id, purpose);
        mailer.send(broker.email, subject, text.replace("{link}", link).replace("{site}", site));
    }

    private static ThreadPoolExecutor queue(String name) {
        return new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(200), Thread.ofPlatform().name(name).daemon().factory());
    }

    private void inBackground(ThreadPoolExecutor queue, Callable<Void> work) {
        if (!enabled()) return;
        try {
            queue.execute(() -> {
                try {
                    work.call();
                } catch (Exception e) {
                    Throwable cause = e;
                    while (cause.getCause() != null) cause = cause.getCause();
                    log.warn("Could not send an email: {}", cause.getClass().getSimpleName()); // the message could contain the address
                }
            });
        } catch (RejectedExecutionException e) {
            log.warn("Too many emails waiting. One was not sent.");
        }
    }

    private static boolean isAddress(String site) {
        try {
            URI uri = URI.create(site);
            return ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) && uri.getHost() != null
                    && uri.getQuery() == null && uri.getFragment() == null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    @PreDestroy
    void stop() throws InterruptedException {
        for (var queue : List.of(lookups, sending)) { // in this order, because a lookup may still ask to send
            queue.shutdown();
            if (!queue.awaitTermination(5, TimeUnit.SECONDS)) queue.shutdownNow();
        }
    }
}
