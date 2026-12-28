package br.com.lembra.people;

import br.com.lembra.common.BirthDate;
import br.com.lembra.common.PhoneNumber;
import br.com.lembra.contacts.Status;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** What the person form sends. */
public record PersonData(
        @NotBlank(message = "Informe o nome.") @Size(max = 120, message = "Use até 120 caracteres.") String name,
        @NotBlank(message = "Informe o telefone.") @PhoneNumber String phone,
        @PhoneNumber String phone2,
        @BirthDate String birthDate,
        @NotNull(message = "Escolha a situação.") Status status,
        LocalDate planDate,
        LocalDate lastContact,
        @Size(max = 80, message = "Use até 80 caracteres.") String insurer,
        @Size(max = 120, message = "Use até 120 caracteres.") String plan,
        @Size(max = 1000, message = "Use até 1000 caracteres.") String notes) {}
