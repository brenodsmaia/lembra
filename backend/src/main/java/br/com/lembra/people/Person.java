package br.com.lembra.people;

import br.com.lembra.common.Texts;
import br.com.lembra.contacts.Contact;
import br.com.lembra.contacts.ContactKey;
import br.com.lembra.contacts.ContactMerge;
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

    @Override
    public ContactKey key() { return ContactKey.person(getId()); }

    /** What to save, given that the form changed only part of the record. Clashes are left in "merge". */
    PersonData merge(PersonData sent, ContactMerge merge) {
        PersonData base = sent.base();
        String mergedName = merge.text("name", base.name(), sent.name(), name);
        String mergedPhone = merge.phone("phone", base.phone(), sent.phone(), phone);
        String mergedPhone2 = merge.phone("phone2", base.phone2(), sent.phone2(), phone2);
        var shared = merge.shared(base, sent, this);
        return new PersonData(mergedName, mergedPhone, mergedPhone2, shared.birthDate(), shared.status(),
                shared.planDate(), shared.lastContact(), shared.insurer(), shared.plan(), shared.notes());
    }

    public String getName() { return name; }
    public String getPhone() { return phone; }
    public String getPhone2() { return phone2; }
}
