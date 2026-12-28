package br.com.lembra.imports;

import br.com.lembra.common.CalendarRules;
import br.com.lembra.common.RuleException;
import br.com.lembra.common.Texts;
import br.com.lembra.companies.CompanyData;
import br.com.lembra.contacts.Status;
import br.com.lembra.people.PersonData;
import java.text.Normalizer;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A contact still under review. Everything is text, as it came from paper or spreadsheet; dates are dd/mm/yyyy.
 * "name" is the person's name or the company's trade name.
 */
record ImportRow(Type type, String name, String phone, String phone2, String cnpj, String decisionMakerPhone, String hrPhone,
                 String contactPhone, String contactPerson, String birthDate, Status status, String planDate, String lastContact,
                 String insurer, String plan) {
    enum Type { PERSON, COMPANY }

    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("dd/MM/uuuu").withResolverStyle(ResolverStyle.STRICT);
    private static final Pattern DAY_MONTH_YEAR = Pattern.compile("(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{4}|\\d{2}))?");
    private static final Pattern ISO = Pattern.compile("(\\d{4})-(\\d{2})-(\\d{2}).*");

    /** Builds the row from loose fields (spreadsheet or photo), inferring what was not written. */
    static ImportRow from(Map<String, String> c) {
        String tradeName = value(c, "tradeName"), cnpj = value(c, "cnpj");
        boolean company = !tradeName.isEmpty() || !cnpj.isEmpty();
        String phone = value(c, "phone"), contact = value(c, "contactPhone");
        String planDate = date(value(c, "planDate"));
        String name = value(c, "name"), contactPerson = value(c, "contactPerson");
        if (company && !tradeName.isEmpty() && contactPerson.isEmpty()) contactPerson = name; // a "Nome" column next to "Empresa" is the contact person
        String status = withoutAccents(value(c, "status"));
        return new ImportRow(company ? Type.COMPANY : Type.PERSON,
                tradeName.isEmpty() ? name : tradeName,
                company ? "" : firstNonEmpty(phone, contact), company ? "" : value(c, "phone2"),
                cnpj.matches("\\d{12,13}") ? "0".repeat(14 - cnpj.length()) + cnpj : cnpj, // Excel drops leading zeros
                company ? value(c, "decisionMakerPhone") : "", company ? value(c, "hrPhone") : "",
                company ? firstNonEmpty(contact, phone, value(c, "phone2")) : "",
                company ? contactPerson : "", birthDate(value(c, "birthDate")),
                status.contains("potencial") || (planDate.isEmpty() && !status.contains("client")) ? Status.LEAD : Status.CLIENT,
                planDate, date(value(c, "lastContact")), value(c, "insurer"), value(c, "plan"));
    }

    PersonData toPerson() {
        return new PersonData(name, phone, phone2, birthDate, status, parseDate("planDate", planDate),
                parseDate("lastContact", lastContact), insurer, plan, null);
    }

    CompanyData toCompany() {
        return new CompanyData(name, cnpj, decisionMakerPhone, hrPhone, contactPhone, contactPerson, birthDate, status,
                parseDate("planDate", planDate), parseDate("lastContact", lastContact), insurer, plan, null);
    }

    static String withoutAccents(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase();
    }

    private static LocalDate parseDate(String field, String text) {
        if (Texts.blankToNull(text) == null) return null;
        try {
            return LocalDate.parse(text.trim(), DATE_FORMAT);
        } catch (DateTimeException e) {
            throw new RuleException(field, "Use uma data como 25/03/2024.");
        }
    }

    /** Normalizes to dd/mm/yyyy. Anything that does not look like a date stays as is, to be fixed in the review. */
    private static String date(String text) {
        Matcher iso = ISO.matcher(text);
        if (iso.matches()) return iso.group(3) + "/" + iso.group(2) + "/" + iso.group(1);
        Matcher m = DAY_MONTH_YEAR.matcher(text);
        if (!m.matches() || m.group(3) == null) return text;
        return twoDigits(m.group(1)) + "/" + twoDigits(m.group(2)) + "/" + (m.group(3).length() == 2 ? "20" : "") + m.group(3);
    }

    /**
     * Birthday with or without year. Two-digit years are read as an adult's: 80 becomes 1980, 05 becomes 2005.
     * The current or previous year is dropped: that is Excel completing a date typed as day and month only.
     */
    private static String birthDate(String text) {
        int currentYear = CalendarRules.today().getYear();
        Matcher typed = DAY_MONTH_YEAR.matcher(text);
        String t = date(text);
        Matcher m = DAY_MONTH_YEAR.matcher(t);
        if (!m.matches()) return t;
        String dayMonth = twoDigits(m.group(1)) + "/" + twoDigits(m.group(2));
        if (m.group(3) == null) return dayMonth;
        int year = Integer.parseInt(m.group(3));
        if (typed.matches() && typed.group(3).length() == 2 && year > currentYear - 18) return dayMonth + "/" + (year - 100);
        return year == currentYear || year == currentYear - 1 ? dayMonth : dayMonth + "/" + year;
    }

    private static String twoDigits(String n) { return n.length() == 1 ? "0" + n : n; }

    private static String value(Map<String, String> fields, String field) {
        String v = fields.get(field);
        return v == null ? "" : v.strip();
    }

    private static String firstNonEmpty(String... texts) {
        for (String t : texts) if (!t.isEmpty()) return t;
        return "";
    }
}
