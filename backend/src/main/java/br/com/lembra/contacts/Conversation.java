package br.com.lembra.contacts;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.LocalDate;

/** What was agreed in one talk. Never put the text in logs, error messages or addresses. */
@Entity
class Conversation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long personId;
    private Long companyId;
    private LocalDate talkedOn;
    private String text;

    protected Conversation() {}

    Conversation(ContactKey owner, LocalDate talkedOn, String text) {
        this.personId = owner.personId();
        this.companyId = owner.companyId();
        this.talkedOn = talkedOn;
        this.text = text;
    }

    void correct(String text) { this.text = text; }

    ContactKey owner() { return new ContactKey(personId, companyId); }

    Long getId() { return id; }
    LocalDate getTalkedOn() { return talkedOn; }
    String getText() { return text; }
}
