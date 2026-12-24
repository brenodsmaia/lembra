package br.com.lembra.reminders;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/** How many months between reminders for each kind of contact. */
public record ReminderIntervals(
        @Min(value = 1, message = "Use de 1 a 60 meses.") @Max(value = 60, message = "Use de 1 a 60 meses.") int personMonths,
        @Min(value = 1, message = "Use de 1 a 60 meses.") @Max(value = 60, message = "Use de 1 a 60 meses.") int companyMonths) {
    static final ReminderIntervals DEFAULT = new ReminderIntervals(2, 3);
}
