package br.com.crmcorretor.comum;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Vazio é aceito; para exigir preenchimento, junte com @NotBlank. */
@Constraint(validatedBy = Validadores.DeCnpj.class)
@Retention(RetentionPolicy.RUNTIME)
public @interface Cnpj {
    String message() default "CNPJ inválido. Confira os números.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
