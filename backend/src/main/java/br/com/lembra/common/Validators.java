package br.com.lembra.common;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.time.DateTimeException;

final class Validators {
    private Validators() {}

    static class PhoneNumberValidator implements ConstraintValidator<PhoneNumber, String> {
        public boolean isValid(String v, ConstraintValidatorContext c) {
            return isBlank(v) || (v.length() <= 30 && v.replaceAll("\\D", "").matches("\\d{10,11}"));
        }
    }

    static class CnpjValidator implements ConstraintValidator<Cnpj, String> {
        public boolean isValid(String v, ConstraintValidatorContext c) {
            return isBlank(v) || isValidCnpj(Texts.cnpj(v));
        }
    }

    static class BirthDateValidator implements ConstraintValidator<BirthDate, String> {
        public boolean isValid(String v, ConstraintValidatorContext c) {
            if (isBlank(v)) return true;
            try {
                CalendarRules.parseDayMonth(v.trim());
                return true;
            } catch (DateTimeException e) {
                return false;
            }
        }
    }

    private static boolean isBlank(String v) { return v == null || v.isBlank(); }

    /** CNPJ check digits, numeric or alphanumeric (value of each character = ASCII code - 48). */
    static boolean isValidCnpj(String cnpj) {
        if (!cnpj.matches("[A-Z0-9]{12}\\d{2}") || cnpj.matches("0{14}")) return false;
        String base = cnpj.substring(0, 12);
        String withFirstDigit = base + checkDigit(base);
        return cnpj.equals(withFirstDigit + checkDigit(withFirstDigit));
    }

    private static int checkDigit(String text) {
        int sum = 0;
        for (int i = text.length() - 1, weight = 2; i >= 0; i--, weight = weight == 9 ? 2 : weight + 1)
            sum += (text.charAt(i) - '0') * weight;
        int remainder = sum % 11;
        return remainder < 2 ? 0 : 11 - remainder;
    }
}
