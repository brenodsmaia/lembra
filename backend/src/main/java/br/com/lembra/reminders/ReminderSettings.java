package br.com.lembra.reminders;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
class ReminderSettings {
    @Id
    Long brokerId;
    int personMonths;
    int companyMonths;

    protected ReminderSettings() {}
}
