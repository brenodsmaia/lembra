package br.com.lembra.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

/**
 * Refuses large bodies before anything reads them: validation such as @Size only runs after the whole JSON is in memory.
 * Runs before login is checked, so it protects every address. A declared size is refused right away;
 * without one (chunked), the bytes are counted while they are read.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class BodySizeFilter extends OncePerRequestFilter {
    /**
     * The largest form is a company update, which sends every field twice (as typed and as loaded):
     * about 6 KB when all are full of accented text, 9 KB at 3 bytes per character (see BodySizeTest).
     */
    static final int DEFAULT_LIMIT = 16 * 1024;
    /** 2000 rows with every field full take 2.6 MB (see BodySizeTest). */
    static final int IMPORT_LIMIT = 4 * 1024 * 1024;

    private final HandlerExceptionResolver errors;

    BodySizeFilter(@Qualifier("handlerExceptionResolver") HandlerExceptionResolver errors) { this.errors = errors; }

    /** Exact addresses only: any other spelling of them gets the small limit. */
    private static long limit(String path) {
        return switch (path) {
            case "/api/imports", "/api/imports/review" -> IMPORT_LIMIT;
            case "/api/imports/spreadsheet", "/api/imports/photo" -> Long.MAX_VALUE; // files: limited by spring.servlet.multipart
            default -> DEFAULT_LIMIT;
        };
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        long limit = limit(req.getRequestURI());
        if (req.getContentLengthLong() > limit) errors.resolveException(req, res, null, new BodyTooLargeException()); // answered by ErrorHandler
        else chain.doFilter(limit == Long.MAX_VALUE ? req : new LimitedRequest(req, limit), res);
    }

    private static class LimitedRequest extends HttpServletRequestWrapper {
        private final long limit;
        private ServletInputStream body;

        LimitedRequest(HttpServletRequest req, long limit) {
            super(req);
            this.limit = limit;
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            if (body == null) body = new LimitedStream(super.getInputStream(), limit);
            return body;
        }

        @Override
        public BufferedReader getReader() throws IOException {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }
    }

    private static class LimitedStream extends ServletInputStream {
        private final ServletInputStream source;
        private long remaining;

        LimitedStream(ServletInputStream source, long limit) {
            this.source = source;
            this.remaining = limit;
        }

        @Override
        public int read() throws IOException {
            int b = source.read();
            if (b >= 0) count(1);
            return b;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            int n = source.read(buffer, offset, length);
            if (n > 0) count(n);
            return n;
        }

        private void count(int bytes) {
            remaining -= bytes;
            if (remaining < 0) throw new BodyTooLargeException();
        }

        @Override
        public boolean isFinished() { return source.isFinished(); }

        @Override
        public boolean isReady() { return source.isReady(); }

        @Override
        public void setReadListener(ReadListener listener) { source.setReadListener(listener); }
    }
}
