package br.com.crmcorretor.acesso;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;

@Configuration
class SegurancaConfig {
    @Bean
    SecurityFilterChain filtros(HttpSecurity http) throws Exception {
        return http
                .csrf(CsrfConfigurer::spa) // o front devolve o cookie XSRF-TOKEN no cabeçalho X-XSRF-TOKEN
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/api/acesso/entrar", "/api/acesso/cadastro").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll()) // telas do front e /actuator/health
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .requestCache(c -> c.disable())
                .logout(l -> l.logoutUrl("/api/acesso/sair")
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
                .build();
    }

    @Bean
    PasswordEncoder senhas() { return new BCryptPasswordEncoder(); }

    /** O login é feito em AcessoController; isto só desliga o usuário padrão do Spring. */
    @Bean
    UserDetailsService semUsuarioPadrao() {
        return nome -> { throw new UsernameNotFoundException(nome); };
    }
}
