package br.com.lembra.schedule;

import br.com.lembra.contacts.Status;
import java.time.LocalDate;
import java.util.List;

/** Something to do on a day. "overdueSince" is only set on late follow-ups, "age" (the one being reached) on birthdays with a known year. "contactPerson" is who to ask for at a company.
 * "returnDate" and "lastConversation" are only set on the next contact (not on its repetitions), and the latter only when a single day is asked. */
record Task(LocalDate date, Type type, Source source, Long contactId, String title, String company, String contactPerson, Status status,
            LocalDate planDate, LocalDate lastContact, LocalDate overdueSince, String insurer, String plan, Integer age, List<Phone> phones,
            LocalDate returnDate, LastConversation lastConversation) {
    enum Type { BIRTHDAY, FOLLOW_UP }

    enum Source { PERSON, COMPANY }

    record Phone(String label, String number) {}

    record LastConversation(LocalDate talkedOn, String text) {}
}
