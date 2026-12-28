package br.com.lembra.contacts;

import br.com.lembra.common.CalendarRules;
import java.time.LocalDate;
import java.util.List;

/** Filters of the people and company lists. */
public enum ContactFilter {
    ALL, OVERDUE, CLIENTS, LEADS;

    public List<Status> statuses() {
        return switch (this) {
            case CLIENTS -> List.of(Status.CLIENT);
            case LEADS -> List.of(Status.LEAD);
            default -> List.of(Status.values());
        };
    }

    /** Only contacts last contacted before this day are listed. */
    public LocalDate lastContactBefore(int months) {
        return this == OVERDUE ? CalendarRules.overdueCutoff(months, CalendarRules.today()) : LocalDate.of(9999, 12, 31);
    }
}
