package br.com.crmcorretor.comum;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Vazio é aceito; para exigir preenchimento, junte com @NotBlank. */
@Constraint(validatedBy = Validadores.DeNascimento.class)
@Retention(RetentionPolicy.RUNTIME)
public @interface Nascimento {
    String message() default "Informe uma data como 05/03/1980. O ano é opcional.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
