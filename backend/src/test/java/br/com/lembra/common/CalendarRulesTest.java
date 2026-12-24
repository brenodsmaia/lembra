package br.com.lembra.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class CalendarRulesTest {
    private static final LocalDate TODAY = d("2026-12-23");

    private static LocalDate d(String text) { return LocalDate.parse(text); }

    @Test
    void overdueFollowUpFallsTodayAndRepeatsFromThere() {
        assertThat(CalendarRules.followUpsBetween(d("2026-11-23"), 2, TODAY, d("2026-12-01"), d("2027-02-28")))
                .containsExactly(TODAY, d("2027-02-23"));
    }

    @Test
    void futureFollowUpDoesNotShowEarly() {
        assertThat(CalendarRules.followUpsBetween(d("2027-01-04"), 3, TODAY, d("2026-12-01"), d("2026-12-31"))).isEmpty();
    }

    @Test
    void monthEndRepetitionKeepsDay31() {
        assertThat(CalendarRules.followUpsBetween(d("2027-01-31"), 1, TODAY, d("2027-01-01"), d("2027-03-31")))
                .containsExactly(d("2027-01-31"), d("2027-02-28"), d("2027-03-31"));
    }

    @Test
    void february29BirthdayFallsOn28InCommonYears() {
        assertThat(CalendarRules.birthdaysBetween("29/02", null, TODAY, d("2027-02-01"), d("2028-03-01")))
                .isEqualTo(List.of(d("2027-02-28"), d("2028-02-29")));
    }

    @Test
    void congratulationsHideOnlyThatYear() {
        assertThat(CalendarRules.birthdaysBetween("23/12", 2026, TODAY, d("2026-12-01"), d("2027-12-31")))
                .containsExactly(d("2027-12-23"));
    }

    @Test
    void numericAndAlphanumericCnpj() {
        assertThat(Validators.isValidCnpj("12ABC34501DE35")).isTrue(); // official example from the Brazilian tax authority
        assertThat(Validators.isValidCnpj("11222333000181")).isTrue();
        assertThat(Validators.isValidCnpj("11222333000182")).isFalse();
        assertThat(Validators.isValidCnpj("00000000000000")).isFalse();
    }

    @Test
    void overdueCutoffMatchesAddingMonths() {
        for (int months : new int[] {1, 2, 3, 12, 60})
            for (LocalDate today = d("2027-01-01"); today.isBefore(d("2028-04-02")); today = today.plusDays(1)) {
                LocalDate cutoff = CalendarRules.overdueCutoff(months, today);
                for (LocalDate contact = cutoff.minusDays(5); contact.isBefore(cutoff.plusDays(5)); contact = contact.plusDays(1))
                    assertThat(contact.isBefore(cutoff)).as("%s + %s months, on %s", contact, months, today).isEqualTo(contact.plusMonths(months).isBefore(today));
            }
    }

    @Test
    void birthYearIsOptionalButMustExist() {
        assertThat(CalendarRules.yearOf("05/03/1980")).isEqualTo(1980);
        assertThat(CalendarRules.yearOf("05/03")).isNull();
        assertThat(CalendarRules.parseDayMonth("29/02/2000")).isEqualTo(CalendarRules.parseDayMonth("29/02"));
        for (String bad : new String[] {"29/02/2001", "05/03/1899", "05/03/2999", "05/03/80", "31/04/1980"})
            org.assertj.core.api.Assertions.assertThatThrownBy(() -> CalendarRules.parseDayMonth(bad)).as(bad).isInstanceOf(java.time.DateTimeException.class);
    }
}
