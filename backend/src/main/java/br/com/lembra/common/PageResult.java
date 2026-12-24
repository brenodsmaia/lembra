package br.com.lembra.common;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

public record PageResult<T>(List<T> items, long total) {
    public static final int SIZE = 20;

    public static <E, T> PageResult<T> from(Page<E> page, Function<E, T> convert) {
        return new PageResult<>(page.map(convert).getContent(), page.getTotalElements());
    }
}
