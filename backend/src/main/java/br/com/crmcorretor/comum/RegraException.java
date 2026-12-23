package br.com.crmcorretor.comum;

/** Regra de negócio violada em um campo do formulário. Vira resposta 400. */
public class RegraException extends RuntimeException {
    private final String campo;

    public RegraException(String campo, String mensagem) {
        super(mensagem);
        this.campo = campo;
    }

    public String getCampo() { return campo; }
}
