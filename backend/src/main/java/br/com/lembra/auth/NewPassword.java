package br.com.lembra.auth;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.nio.charset.StandardCharsets;

/** The rules for a password being created, at sign-up or through a link. */
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = NewPassword.Validator.class)
@interface NewPassword {
    String message() default "";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<NewPassword, String> {
        @Override
        public boolean isValid(String password, ConstraintValidatorContext c) {
            String problem = password == null || password.isBlank() ? "Crie uma senha."
                    : password.length() < 8 ? "Use pelo menos 8 caracteres."
                    : password.getBytes(StandardCharsets.UTF_8).length > 72 ? "Use uma senha menor." // BCrypt limit
                    : null;
            if (problem == null) return true;
            c.disableDefaultConstraintViolation();
            c.buildConstraintViolationWithTemplate(problem).addConstraintViolation();
            return false;
        }
    }
}
