package br.com.lembra.common;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Blank is accepted; add @NotBlank to make it required. */
@Constraint(validatedBy = Validators.CnpjValidator.class)
@Retention(RetentionPolicy.RUNTIME)
public @interface Cnpj {
    String message() default "CNPJ inválido. Confira os números.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
