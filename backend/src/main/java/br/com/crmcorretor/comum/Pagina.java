package br.com.crmcorretor.comum;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

public record Pagina<T>(List<T> itens, long total) {
    public static final int TAMANHO = 20;

    public static <E, T> Pagina<T> de(Page<E> pagina, Function<E, T> converter) {
        return new Pagina<>(pagina.map(converter).getContent(), pagina.getTotalElements());
    }
}
