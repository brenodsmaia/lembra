package br.com.lembra.common;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/** Date rules. Pure functions: they receive "today" to be easy to test. */
public final class CalendarRules {
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    private CalendarRules() {}

    public static LocalDate today() {
        return LocalDate.now(BRASILIA);
    }

    /** The day the next contact shows in the schedule: an overdue one falls on today. */
    public static LocalDate firstFollowUp(LocalDate next, LocalDate today) {
        return next.isBefore(today) ? today : next;
    }

    /** Follow-up days between "from" and "to". An overdue one falls on today, and repetitions start there. */
    public static List<LocalDate> followUpsBetween(LocalDate next, int months, LocalDate today, LocalDate from, LocalDate to) {
        LocalDate start = firstFollowUp(next, today);
        List<LocalDate> days = new ArrayList<>();
        LocalDate day = start;
        for (int i = 1; !day.isAfter(to); i++) {
            if (!day.isBefore(from)) days.add(day);
            day = start.plusMonths((long) i * months); // always from the start: 31/01, 28/02, 31/03
        }
        return days;
    }

    /** Overdue means last contacted before this day. Same rule as "last contact + months < today". */
    public static LocalDate overdueCutoff(int months, LocalDate today) {
        LocalDate cutoff = today.minusMonths(months);
        return cutoff.plusMonths(months).isBefore(today) ? cutoff.plusDays(1) : cutoff; // 31/03 minus 1 month is 28/02, which was due on 28/03
    }

    /** Birthdays from today on, except in years already congratulated. */
    public static List<LocalDate> birthdaysBetween(String birthDate, Integer congratulatedYear, LocalDate today, LocalDate from, LocalDate to) {
        List<LocalDate> days = new ArrayList<>();
        if (birthDate == null) return days;
        MonthDay date = parseDayMonth(birthDate);
        for (int year = from.getYear(); year <= to.getYear(); year++) {
            LocalDate day = date.atYear(year); // 29/02 becomes 28/02 in common years
            boolean done = congratulatedYear != null && congratulatedYear == year;
            if (!done && !day.isBefore(today) && !day.isBefore(from) && !day.isAfter(to)) days.add(day);
        }
        return days;
    }

    /** Day and month of "dd/mm" or "dd/mm/yyyy". Throws DateTimeException if the date does not exist. */
    public static MonthDay parseDayMonth(String text) {
        if (!text.matches("\\d{2}/\\d{2}(/\\d{4})?")) throw new DateTimeException("Expected dd/mm or dd/mm/yyyy");
        MonthDay date = MonthDay.of(Integer.parseInt(text.substring(3, 5)), Integer.parseInt(text.substring(0, 2)));
        Integer year = yearOf(text);
        if (year != null) {
            if (!date.isValidYear(year)) throw new DateTimeException("29/02 only exists in leap years");
            if (year < 1900 || date.atYear(year).isAfter(today())) throw new DateTimeException("Invalid birth year");
        }
        return date;
    }

    /** Birth year, or null when only day and month are known. */
    public static Integer yearOf(String birthDate) {
        return birthDate != null && birthDate.length() == 10 ? Integer.valueOf(birthDate.substring(6)) : null;
    }
}
