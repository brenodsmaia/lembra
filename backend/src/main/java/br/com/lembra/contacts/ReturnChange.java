package br.com.lembra.contacts;

import java.time.LocalDate;

/** "returnDate" is the day wanted and "shown" the one on the screen that asks; null means no return. */
public record ReturnChange(LocalDate returnDate, LocalDate shown) {}
