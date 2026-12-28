package br.com.lembra.companies;

import br.com.lembra.common.Texts;
import br.com.lembra.contacts.Contact;
import jakarta.persistence.Entity;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@DynamicUpdate // saves only what changed, so simultaneous contact and congratulations updates do not erase each other
public class Company extends Contact {
    private String tradeName;
    private String cnpj;
    private String decisionMakerPhone;
    private String hrPhone;
    private String contactPhone;
    private String contactPerson;

    protected Company() {}

    public Company(Long brokerId, CompanyData data) {
        super(brokerId);
        update(data);
    }

    void update(CompanyData d) {
        tradeName = d.tradeName().trim();
        cnpj = Texts.cnpj(d.cnpj());
        decisionMakerPhone = Texts.phone(d.decisionMakerPhone());
        hrPhone = Texts.phone(d.hrPhone());
        contactPhone = Texts.phone(d.contactPhone());
        contactPerson = Texts.blankToNull(d.contactPerson());
        track(d.status(), d.planDate(), d.lastContact(), d.birthDate());
        setPlan(d.insurer(), d.plan());
        setNotes(d.notes());
    }

    public String getTradeName() { return tradeName; }
    public String getCnpj() { return cnpj; }
    public String getDecisionMakerPhone() { return decisionMakerPhone; }
    public String getHrPhone() { return hrPhone; }
    public String getContactPhone() { return contactPhone; }
    public String getContactPerson() { return contactPerson; }
}
