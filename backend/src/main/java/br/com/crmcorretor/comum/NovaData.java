package br.com.crmcorretor.comum;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record NovaData(@NotNull(message = "Informe a data.") LocalDate data) {}
