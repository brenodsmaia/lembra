package br.com.crmcorretor.comum;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.time.DateTimeException;

final class Validadores {
    private Validadores() {}

    static class DeTelefone implements ConstraintValidator<Telefone, String> {
        public boolean isValid(String v, ConstraintValidatorContext c) {
            return vazio(v) || (v.length() <= 30 && v.replaceAll("\\D", "").matches("\\d{10,11}"));
        }
    }

    static class DeCnpj implements ConstraintValidator<Cnpj, String> {
        public boolean isValid(String v, ConstraintValidatorContext c) {
            return vazio(v) || cnpjValido(Textos.cnpj(v));
        }
    }

    static class DeNascimento implements ConstraintValidator<Nascimento, String> {
        public boolean isValid(String v, ConstraintValidatorContext c) {
            if (vazio(v)) return true;
            try {
                Calendario.lerDiaMes(v.trim());
                return true;
            } catch (DateTimeException e) {
                return false;
            }
        }
    }

    private static boolean vazio(String v) { return v == null || v.isBlank(); }

    /** Dígitos verificadores do CNPJ, numérico ou alfanumérico (valor de cada caractere = código ASCII - 48). */
    static boolean cnpjValido(String cnpj) {
        if (!cnpj.matches("[A-Z0-9]{12}\\d{2}") || cnpj.matches("0{14}")) return false;
        String base = cnpj.substring(0, 12);
        String primeiro = base + digito(base);
        return cnpj.equals(primeiro + digito(primeiro));
    }

    private static int digito(String texto) {
        int soma = 0;
        for (int i = texto.length() - 1, peso = 2; i >= 0; i--, peso = peso == 9 ? 2 : peso + 1)
            soma += (texto.charAt(i) - '0') * peso;
        int resto = soma % 11;
        return resto < 2 ? 0 : 11 - resto;
    }
}
