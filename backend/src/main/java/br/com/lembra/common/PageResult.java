package br.com.lembra.common;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

public record PageResult<T>(List<T> items, long total) {
    private static final int SIZE = 20;
    private static final int MAX_PAGE = 100_000; // far beyond any list; larger numbers overflow in the database query

    public static PageRequest request(int page) { return PageRequest.of(Math.clamp(page, 0, MAX_PAGE), SIZE); }

    public static <E, T> PageResult<T> from(Page<E> page, Function<E, T> convert) {
        return new PageResult<>(page.map(convert).getContent(), page.getTotalElements());
    }
}
