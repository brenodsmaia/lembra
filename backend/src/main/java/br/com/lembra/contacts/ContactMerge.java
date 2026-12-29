package br.com.lembra.contacts;

import br.com.lembra.common.CalendarRules;
import br.com.lembra.common.Texts;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/**
 * Combines what a form sends with what is saved now, field by field, using "base": what the form had when it loaded.
 * Only what the form changed is applied. Values are compared the way they are stored.
 */
public class ContactMerge {
    private static final String CHANGED_ELSEWHERE = "Este campo foi alterado em outra tela.";

    /** The merged values of the common fields. */
    public record Shared(String birthDate, Status status, LocalDate planDate, LocalDate lastContact,
                         String insurer, String plan, String notes) implements ContactData {}

    /** Status and plan date only make sense together. */
    private record Situation(Status status, LocalDate planDate) {
        static Situation of(Status status, LocalDate planDate) {
            return new Situation(status, status == Status.LEAD ? null : planDate);
        }
    }

    private final Map<String, String> conflicts = new LinkedHashMap<>();

    public String text(String field, String base, String sent, String current) {
        return value(field, Texts.blankToNull(base), Texts.blankToNull(sent), Texts.blankToNull(current));
    }

    public String phone(String field, String base, String sent, String current) {
        return value(field, Texts.phone(base), Texts.phone(sent), Texts.phone(current));
    }

    public String cnpj(String field, String base, String sent, String current) {
        return value(field, normalizedCnpj(base), normalizedCnpj(sent), normalizedCnpj(current));
    }

    public Shared shared(ContactData base, ContactData sent, Contact current) {
        Contact.validate(sent); // the form is checked as sent, before looking for conflicts
        Situation situation = value("status", Situation.of(base.status(), base.planDate()),
                Situation.of(sent.status(), sent.planDate()), Situation.of(current.getStatus(), current.getPlanDate()));
        return new Shared(
                text("birthDate", base.birthDate(), sent.birthDate(), current.getBirthDate()),
                situation.status(), situation.planDate(),
                lastContact(base.lastContact(), sent.lastContact(), current.getLastContact(), situation.planDate()),
                text("insurer", base.insurer(), sent.insurer(), current.getInsurer()),
                text("plan", base.plan(), sent.plan(), current.getPlan()),
                text("notes", base.notes(), sent.notes(), current.getNotes()));
    }

    /** Field name and message of each clash. When there is any, nothing may be saved. */
    public Map<String, String> conflicts() { return conflicts; }

    private <V> V value(String field, V base, V sent, V current) {
        if (Objects.equals(sent, base)) return current;
        if (!Objects.equals(current, base) && !Objects.equals(current, sent)) conflicts.put(field, CHANGED_ELSEWHERE);
        return sent;
    }

    /** An erased date is saved as the plan date or today (see Contact.track), so repeating that save is no conflict. */
    private LocalDate lastContact(LocalDate base, LocalDate sent, LocalDate current, LocalDate planDate) {
        if (Objects.equals(sent, base)) return current;
        LocalDate stored = sent != null ? sent : planDate != null ? planDate : CalendarRules.today();
        if (!Objects.equals(current, base) && !Objects.equals(current, stored)) conflicts.put("lastContact", CHANGED_ELSEWHERE);
        return sent;
    }

    private static String normalizedCnpj(String text) {
        return text == null ? null : Texts.blankToNull(Texts.cnpj(text));
    }
}
