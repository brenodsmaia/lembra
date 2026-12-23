package br.com.crmcorretor.comum;

public final class Textos {
    private Textos() {}

    public static String opcional(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }

    /** Guarda telefone só com números. */
    public static String telefone(String texto) {
        return texto == null ? null : opcional(texto.replaceAll("\\D", ""));
    }

    /** Guarda CNPJ sem pontuação. Letras são aceitas (CNPJ alfanumérico). */
    public static String cnpj(String texto) {
        return texto.toUpperCase().replaceAll("[^A-Z0-9]", "");
    }

    /** Números para procurar em telefones. Com letras ("Loja 24"), a busca é por nome, não por telefone. */
    public static String numerosDaBusca(String busca) {
        return busca.matches("(?s).*\\p{L}.*") ? "" : busca.replaceAll("\\D", "");
    }
}
