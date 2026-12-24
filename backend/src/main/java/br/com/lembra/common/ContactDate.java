package br.com.lembra.common;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record ContactDate(@NotNull(message = "Informe a data.") LocalDate date) {}
