package br.com.lembra.common;

import java.util.Map;

/** The record was changed elsewhere in the same fields the form is saving. Becomes a 409 response. */
public class ConflictException extends RuntimeException {
    private final transient Map<String, String> fields;
    private final transient Object current;

    public ConflictException(Map<String, String> fields, Object current) {
        super("Este cadastro foi alterado em outra tela."); // no record data: exceptions can end up in the logs
        this.fields = fields;
        this.current = current;
    }

    public Map<String, String> getFields() { return fields; }
    public Object getCurrent() { return current; }
}
