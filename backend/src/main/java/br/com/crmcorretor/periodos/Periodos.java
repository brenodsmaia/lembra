package br.com.crmcorretor.periodos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/** De quantos em quantos meses lembrar de cada tipo de cadastro. */
public record Periodos(
        @Min(value = 1, message = "Use de 1 a 60 meses.") @Max(value = 60, message = "Use de 1 a 60 meses.") int mesesPessoas,
        @Min(value = 1, message = "Use de 1 a 60 meses.") @Max(value = 60, message = "Use de 1 a 60 meses.") int mesesEmpresas) {
    static final Periodos PADRAO = new Periodos(2, 3);
}
