package br.com.lembra.people;

import br.com.lembra.common.Texts;
import br.com.lembra.contacts.Contact;
import jakarta.persistence.Entity;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@DynamicUpdate // saves only what changed, so simultaneous contact and congratulations updates do not erase each other
public class Person extends Contact {
    private String name;
    private String phone;
    private String phone2;

    protected Person() {}

    public Person(Long brokerId, PersonData data) {
        super(brokerId);
        update(data);
    }

    void update(PersonData d) {
        name = d.name().trim();
        phone = Texts.phone(d.phone());
        phone2 = Texts.phone(d.phone2());
        track(d.status(), d.planDate(), d.lastContact(), d.birthDate());
        setPlan(d.insurer(), d.plan());
        setNotes(d.notes());
    }

    public String getName() { return name; }
    public String getPhone() { return phone; }
    public String getPhone2() { return phone2; }
}
