package br.com.lembra.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.time.Duration;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

@Configuration
class SecurityConfig {
    /** The browser only runs and loads what this server sends. Inline styles are allowed because MUI (Emotion) creates them. */
    private static final String CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    private static final RequestMatcher API = PathPatternRequestMatcher.withDefaults().matcher("/api/**");

    /** What a screen needs to find out who is logged in, log in or log out, whatever account it was showing. Exact addresses only. */
    private static final Set<String> FOR_ANY_ACCOUNT = Set.of("/api/auth/me", "/api/auth/login", "/api/auth/logout",
            "/api/auth/register", "/api/auth/options", "/api/auth/password/forgot", "/api/auth/password/reset");

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, @Value("${server.servlet.session.cookie.max-age}") Duration loginDuration) throws Exception {
        return http
                .csrf(CsrfConfigurer::spa) // the frontend sends the XSRF-TOKEN cookie back in the X-XSRF-TOKEN header
                // Filters added before the same one run in this order, and the next two depend on who is logged in
                .addFilterBefore((req, res, chain) -> endExpiredSession(req, res, chain, loginDuration), CsrfFilter.class)
                .addFilterBefore(SecurityConfig::requireLoginForFiles, CsrfFilter.class)
                .addFilterBefore(SecurityConfig::requireTheAccountOnScreen, CsrfFilter.class) // also before a file is read
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/api/auth/login", "/api/auth/register", "/api/auth/options",
                                "/api/auth/password/forgot", "/api/auth/password/reset").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll()) // frontend pages and /actuator/health
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .headers(h -> h // Spring already adds the others, including HTTPS only (HSTS) when the request came through HTTPS
                        .httpStrictTransportSecurity(t -> t.includeSubDomains(false)) // the owner may have other sites under the same domain
                        .contentSecurityPolicy(c -> c.policyDirectives(CONTENT_SECURITY_POLICY))
                        .referrerPolicy(r -> r.policy(ReferrerPolicy.SAME_ORIGIN))
                        // Choosing or taking a photo in a file field does not depend on the "camera" permission.
                        .permissionsPolicyHeader(p -> p.policy("camera=(), microphone=(), geolocation=(), payment=(), usb=()")))
                .requestCache(c -> c.disable())
                .logout(l -> l.logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
                .build();
    }

    /**
     * A login lasts a fixed time from the moment of logging in, even when in use. After that the session is deleted and the
     * request goes on as one without a login, so logging in again and the other open addresses keep working.
     */
    private static void endExpiredSession(ServletRequest req, ServletResponse res, FilterChain chain, Duration loginDuration)
            throws IOException, ServletException {
        var request = (HttpServletRequest) req;
        if (API.matches(request) && request.getSession(false) instanceof HttpSession session
                && System.currentTimeMillis() - session.getCreationTime() >= loginDuration.toMillis()) {
            session.invalidate();
            SecurityContextHolder.clearContext();
        }
        chain.doFilter(req, res);
    }

    /**
     * The CSRF check runs before the login check and looks for its token among the form fields too, which makes Tomcat
     * store the uploaded file. This runs earlier still, so strangers cannot fill the temporary folder.
     */
    private static void requireLoginForFiles(ServletRequest req, ServletResponse res, FilterChain chain) throws IOException, ServletException {
        String type = req.getContentType();
        boolean file = type != null && type.toLowerCase(Locale.ROOT).startsWith("multipart/");
        if (file && SecurityContextHolder.getContext().getAuthentication() == null)
            ((HttpServletResponse) res).setStatus(HttpStatus.UNAUTHORIZED.value());
        else chain.doFilter(req, res);
    }

    /**
     * All tabs of a browser share the session, so a screen says in X-Broker which account it is showing. If that is not the
     * logged-in one, the answer is an empty 401 and nothing is read or saved. The header can only refuse: the data is always
     * filtered by the session. Without the header, or without a login, nothing changes.
     */
    private static void requireTheAccountOnScreen(ServletRequest req, ServletResponse res, FilterChain chain) throws IOException, ServletException {
        var request = (HttpServletRequest) req;
        var shown = Collections.list(request.getHeaders("X-Broker"));
        if (!shown.isEmpty() && API.matches(request)
                && !FOR_ANY_ACCOUNT.contains(request.getRequestURI().substring(request.getContextPath().length()))
                && SecurityContextHolder.getContext().getAuthentication() instanceof Authentication login
                && login.getPrincipal() instanceof LoggedInBroker me
                && !shown.stream().allMatch(me.id().toString()::equals))
            ((HttpServletResponse) res).setStatus(HttpStatus.UNAUTHORIZED.value()); // sendError would add a body
        else chain.doFilter(req, res);
    }

    @Bean
    PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }

    /** Login happens in AuthController; this only turns off Spring's default user. */
    @Bean
    UserDetailsService noDefaultUser() {
        return name -> { throw new UsernameNotFoundException(name); };
    }
}
