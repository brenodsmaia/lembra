package br.com.lembra.common;

public final class Texts {
    private Texts() {}

    /**
     * For required texts saved trimmed, with @Pattern: something must be left after trim(). @NotBlank alone accepts
     * some control characters, such as U+0000, which trim() drops.
     */
    public static final String LEFT_AFTER_TRIM = "(?s).*[^\\x00-\\x20].*";

    /** Trimming also drops control characters, which are not blank: a text of only those is empty too. */
    public static String blankToNull(String text) {
        if (text == null || text.isBlank()) return null;
        String trimmed = text.trim();
        return trimmed.isEmpty() ? null : trimmed;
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
