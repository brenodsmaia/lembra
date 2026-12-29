package br.com.lembra.contacts;

import java.time.LocalDate;

/** What the person and company forms have in common. */
public interface ContactData {
    String birthDate();
    Status status();
    LocalDate planDate();
    LocalDate lastContact();
    String insurer();
    String plan();
    String notes();
}
