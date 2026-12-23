package br.com.crmcorretor.acesso;

import java.io.Serializable;
import java.security.Principal;

/** Quem está usando o sistema. Os controllers recebem com @AuthenticationPrincipal. */
public record CorretorLogado(Long id, String nome, String email) implements Principal, Serializable {
    @Override
    public String getName() { return id.toString(); }
}
