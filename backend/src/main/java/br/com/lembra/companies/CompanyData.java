package br.com.lembra.companies;

import br.com.lembra.common.BirthDate;
import br.com.lembra.common.Cnpj;
import br.com.lembra.common.PhoneNumber;
import br.com.lembra.common.Texts;
import br.com.lembra.contacts.ContactData;
import br.com.lembra.contacts.Status;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** What the company form sends. The birthday is the contact person's. */
public record CompanyData(
        @NotBlank(message = "Informe o nome fantasia.") @Pattern(regexp = Texts.LEFT_AFTER_TRIM, message = "Informe o nome fantasia.")
        @Size(max = 120, message = "Use até 120 caracteres.") String tradeName,
        @NotBlank(message = "Informe o CNPJ.") @Cnpj String cnpj,
        @PhoneNumber String decisionMakerPhone,
        @PhoneNumber String hrPhone,
        @PhoneNumber String contactPhone,
        @Size(max = 120, message = "Use até 120 caracteres.") String contactPerson,
        @BirthDate String birthDate,
        @NotNull(message = "Escolha a situação.") Status status,
        LocalDate planDate,
        LocalDate lastContact,
        @Size(max = 80, message = "Use até 80 caracteres.") String insurer,
        @Size(max = 120, message = "Use até 120 caracteres.") String plan,
        @Size(max = 1000, message = "Use até 1000 caracteres.") String notes,
        CompanyData base) implements ContactData { // only on update: the values the form loaded. Not validated

    /** A new record has no base. */
    public CompanyData(String tradeName, String cnpj, String decisionMakerPhone, String hrPhone, String contactPhone, String contactPerson,
                       String birthDate, Status status, LocalDate planDate, LocalDate lastContact, String insurer, String plan, String notes) {
        this(tradeName, cnpj, decisionMakerPhone, hrPhone, contactPhone, contactPerson, birthDate, status, planDate, lastContact, insurer, plan, notes, null);
    }
}
