package br.com.lembra.common;

public final class Texts {
    private Texts() {}

    public static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    /** Stores phones as digits only. */
    public static String phone(String text) {
        return text == null ? null : blankToNull(text.replaceAll("\\D", ""));
    }

    /** Stores CNPJ (company tax ID) without punctuation. Letters are allowed (alphanumeric CNPJ). */
    public static String cnpj(String text) {
        return text.toUpperCase().replaceAll("[^A-Z0-9]", "");
    }

    /** Digits to look for in phones. With letters ("Loja 24"), the search is by name, not phone. */
    public static String searchDigits(String search) {
        return search.matches("(?s).*\\p{L}.*") ? "" : search.replaceAll("\\D", "");
    }
}
