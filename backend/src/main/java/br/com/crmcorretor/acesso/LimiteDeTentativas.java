package br.com.crmcorretor.acesso;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Bloqueia por 15 minutos o e-mail que errar a senha 10 vezes. Fica na memória de cada servidor. */
@Component
class LimiteDeTentativas {
    private static final int MAXIMO = 10;
    private static final Duration JANELA = Duration.ofMinutes(15);

    private record Falhas(int quantas, Instant desde) {
        boolean venceu() { return desde.plus(JANELA).isBefore(Instant.now()); }
    }

    private final Map<String, Falhas> porEmail = new ConcurrentHashMap<>();

    /** Conta antes de conferir a senha: assim, pedidos simultâneos também respeitam o limite. */
    boolean liberado(String email) {
        if (porEmail.size() > 10_000) porEmail.values().removeIf(Falhas::venceu);
        return porEmail.merge(email, new Falhas(1, Instant.now()),
                (atual, nova) -> atual.venceu() ? nova : new Falhas(atual.quantas + 1, atual.desde)).quantas <= MAXIMO;
    }

    void acertou(String email) { porEmail.remove(email); }
}
