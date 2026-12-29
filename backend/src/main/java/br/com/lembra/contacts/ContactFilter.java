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

    /** Contacts with an agreed return are listed only if it is before this day. */
    public LocalDate returnBefore() {
        return this == OVERDUE ? CalendarRules.today() : LocalDate.of(9999, 12, 31);
    }

    /** Contacts without an agreed return are listed only if last contacted before this day. */
    public LocalDate lastContactBefore(int months) {
        return this == OVERDUE ? CalendarRules.overdueCutoff(months, CalendarRules.today()) : LocalDate.of(9999, 12, 31);
    }
}
