package br.com.lembra.common;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Blank is accepted; add @NotBlank to make it required. */
@Constraint(validatedBy = Validators.PhoneNumberValidator.class)
@Retention(RetentionPolicy.RUNTIME)
public @interface PhoneNumber {
    String message() default "Informe o telefone com DDD.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
