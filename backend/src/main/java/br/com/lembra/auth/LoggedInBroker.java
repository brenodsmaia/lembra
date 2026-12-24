package br.com.lembra.auth;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.io.Serializable;
import java.security.Principal;

/**
 * Who is using the system. Controllers receive it with @AuthenticationPrincipal.
 * The component is not called "name" because Principal.getName() is the id, which Spring Session stores.
 */
public record LoggedInBroker(Long id, @JsonProperty("name") String fullName, String email) implements Principal, Serializable {
    @Override
    @JsonIgnore
    public String getName() { return id.toString(); }
}
