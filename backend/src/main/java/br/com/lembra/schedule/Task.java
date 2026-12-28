package br.com.lembra.schedule;

import br.com.lembra.contacts.Status;
import java.time.LocalDate;
import java.util.List;

/** Something to do on a day. "overdueSince" is only set on late follow-ups, "age" (the one being reached) on birthdays with a known year. "contactPerson" is who to ask for at a company. */
record Task(LocalDate date, Type type, Source source, Long contactId, String title, String company, String contactPerson, Status status,
            LocalDate planDate, LocalDate lastContact, LocalDate overdueSince, String insurer, String plan, Integer age, List<Phone> phones) {
    enum Type { BIRTHDAY, FOLLOW_UP }

    enum Source { PERSON, COMPANY }

    record Phone(String label, String number) {}
}
