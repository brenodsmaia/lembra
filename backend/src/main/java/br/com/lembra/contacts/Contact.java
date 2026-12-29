package br.com.lembra.contacts;

import br.com.lembra.common.CalendarRules;
import br.com.lembra.common.RuleException;
import br.com.lembra.common.Texts;
import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import java.time.LocalDate;
import java.util.Objects;

/**
 * What Person and Company have in common: owner, status and follow-up.
 * Not a table: each subclass stores these columns in its own table.
 */
@MappedSuperclass
public abstract class Contact {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, updatable = false)
    private Long brokerId;
    @Enumerated(EnumType.STRING)
    private Status status;
    private LocalDate planDate;
    private LocalDate lastContact;
    private String birthDate;
    private Integer congratulatedYear;
    private LocalDate returnDate; // day to get back; changed by "Falei hoje", its undo, the return routes and the old last-contact route, never by the form
    private String insurer;
    private String plan;
    private String notes;

    protected Contact() {}

    protected Contact(Long brokerId) {
        this.brokerId = brokerId;
    }

    /** Without a last contact date, use the plan date (client) or today (lead). */
    protected void track(Status status, LocalDate planDate, LocalDate lastContact, String birthDate) {
        requirePlanDate(status, planDate);
        this.status = status;
        this.planDate = status == Status.CLIENT ? planDate : null;
        logContact(lastContact != null ? lastContact
                : this.planDate != null ? this.planDate : CalendarRules.today());
        String updated = Texts.blankToNull(birthDate);
        if (!Objects.equals(dayMonth(this.birthDate), dayMonth(updated))) congratulatedYear = null; // a corrected day goes back to the schedule; just adding the year does not
        this.birthDate = updated;
    }

    protected void setPlan(String insurer, String plan) {
        this.insurer = Texts.blankToNull(insurer);
        this.plan = Texts.blankToNull(plan);
    }

    protected void setNotes(String notes) { this.notes = Texts.blankToNull(notes); }

    public void logContact(LocalDate day) {
        requireNotFuture("lastContact", day);
        lastContact = day;
    }

    /** The route of tabs opened before return dates existed: if the date is today, they talked, which ends the return. */
    public void replaceLastContact(LocalDate day) {
        logContact(day);
        if (day.equals(CalendarRules.today())) returnDate = null;
    }

    /** "Falei hoje": the talk of today replaces whatever return was agreed before. */
    void talk(LocalDate agreedReturn) {
        requireNewReturn(agreedReturn);
        lastContact = CalendarRules.today();
        returnDate = agreedReturn;
    }

    /** Undoes a talk. The return given back may already be past. */
    void restore(LocalDate day, LocalDate agreedReturn) {
        requireRestorableReturn(agreedReturn);
        logContact(day);
        returnDate = agreedReturn;
    }

    /**
     * Moves the return to another day, or cancels it (null), without a talk. False, and nothing changes, when the
     * stored return is no longer the one the screen was showing.
     */
    public boolean changeReturn(ReturnChange change) {
        requireNewReturn(change.returnDate());
        return replaceReturn(change);
    }

    /** Undoes changeReturn. The return given back may already be past. */
    public boolean undoReturn(ReturnChange change) {
        requireRestorableReturn(change.returnDate());
        return replaceReturn(change);
    }

    private boolean replaceReturn(ReturnChange change) {
        if (Objects.equals(returnDate, change.returnDate())) return true; // a repeated request, after a lost response
        if (!Objects.equals(returnDate, change.shown())) return false;
        returnDate = change.returnDate();
        return true;
    }

    public void congratulate() { congratulatedYear = CalendarRules.today().getYear(); }

    public void undoCongratulations() { congratulatedYear = null; }

    public LocalDate nextContact(int months) { return returnDate != null ? returnDate : lastContact.plusMonths(months); }

    public abstract ContactKey key();

    /** The date rules of a form, without changing anything. */
    static void validate(ContactData data) {
        requirePlanDate(data.status(), data.planDate());
        requireNotFuture("lastContact", data.lastContact());
    }

    private static void requirePlanDate(Status status, LocalDate planDate) {
        if (status == Status.CLIENT && planDate == null)
            throw new RuleException("planDate", "Informe a data de geração do plano.");
        requireNotFuture("planDate", planDate);
    }

    private static void requireNotFuture(String field, LocalDate day) {
        if (day == null) return;
        if (day.isAfter(CalendarRules.today())) throw new RuleException(field, "A data não pode ser futura.");
        if (day.getYear() < 1950) throw new RuleException(field, "Confira o ano informado.");
    }

    private static void requireNewReturn(LocalDate day) {
        if (day != null && day.isBefore(CalendarRules.today()))
            throw new RuleException("returnDate", "Escolha um dia de hoje em diante.");
        requireWithinTwoYears(day);
    }

    private static void requireRestorableReturn(LocalDate day) {
        requireWithinTwoYears(day);
        if (day != null && day.getYear() < 1950) throw new RuleException("returnDate", "Confira o ano informado.");
    }

    private static void requireWithinTwoYears(LocalDate day) {
        if (day != null && day.isAfter(CalendarRules.today().plusYears(2)))
            throw new RuleException("returnDate", "Escolha um dia até dois anos à frente.");
    }

    private static String dayMonth(String birthDate) { return birthDate == null ? null : birthDate.substring(0, 5); }

    public Long getId() { return id; }
    public Long getBrokerId() { return brokerId; }
    public Status getStatus() { return status; }
    public LocalDate getPlanDate() { return planDate; }
    public LocalDate getLastContact() { return lastContact; }
    public String getBirthDate() { return birthDate; }
    public Integer getCongratulatedYear() { return congratulatedYear; }
    public String getInsurer() { return insurer; }
    public String getPlan() { return plan; }
    public String getNotes() { return notes; }
    public LocalDate getReturnDate() { return returnDate; }
}
