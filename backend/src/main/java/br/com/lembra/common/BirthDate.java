package br.com.lembra.common;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Blank is accepted; add @NotBlank to make it required. */
@Constraint(validatedBy = Validators.BirthDateValidator.class)
@Retention(RetentionPolicy.RUNTIME)
public @interface BirthDate {
    String message() default "Informe uma data como 05/03/1980. O ano é opcional.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
