package br.com.crmcorretor.comum;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Vazio é aceito; para exigir preenchimento, junte com @NotBlank. */
@Constraint(validatedBy = Validadores.DeTelefone.class)
@Retention(RetentionPolicy.RUNTIME)
public @interface Telefone {
    String message() default "Informe o telefone com DDD.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
