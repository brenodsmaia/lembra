package br.com.lembra.common;

/** Business rule broken by a form field. Becomes a 400 response. */
public class RuleException extends RuntimeException {
    private final String field;

    public RuleException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() { return field; }
}
