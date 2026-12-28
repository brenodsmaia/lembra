package br.com.lembra.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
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

@Configuration
class SecurityConfig {
    /** The browser only runs and loads what this server sends. Inline styles are allowed because MUI (Emotion) creates them. */
    private static final String CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(CsrfConfigurer::spa) // the frontend sends the XSRF-TOKEN cookie back in the X-XSRF-TOKEN header
                .addFilterBefore(SecurityConfig::requireLoginForFiles, CsrfFilter.class)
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

    @Bean
    PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }

    /** Login happens in AuthController; this only turns off Spring's default user. */
    @Bean
    UserDetailsService noDefaultUser() {
        return name -> { throw new UsernameNotFoundException(name); };
    }
}
