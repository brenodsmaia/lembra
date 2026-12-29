package br.com.lembra.companies;

import br.com.lembra.common.Texts;
import br.com.lembra.contacts.Contact;
import br.com.lembra.contacts.ContactKey;
import br.com.lembra.contacts.ContactMerge;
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

    @Override
    public ContactKey key() { return ContactKey.company(getId()); }

    /** What to save, given that the form changed only part of the record. Clashes are left in "merge". */
    CompanyData merge(CompanyData sent, ContactMerge merge) {
        CompanyData base = sent.base();
        String mergedTradeName = merge.text("tradeName", base.tradeName(), sent.tradeName(), tradeName);
        String mergedCnpj = merge.cnpj("cnpj", base.cnpj(), sent.cnpj(), cnpj);
        String mergedDecisionMakerPhone = merge.phone("decisionMakerPhone", base.decisionMakerPhone(), sent.decisionMakerPhone(), decisionMakerPhone);
        String mergedHrPhone = merge.phone("hrPhone", base.hrPhone(), sent.hrPhone(), hrPhone);
        String mergedContactPhone = merge.phone("contactPhone", base.contactPhone(), sent.contactPhone(), contactPhone);
        String mergedContactPerson = merge.text("contactPerson", base.contactPerson(), sent.contactPerson(), contactPerson);
        var shared = merge.shared(base, sent, this);
        return new CompanyData(mergedTradeName, mergedCnpj, mergedDecisionMakerPhone, mergedHrPhone, mergedContactPhone,
                mergedContactPerson, shared.birthDate(), shared.status(), shared.planDate(), shared.lastContact(),
                shared.insurer(), shared.plan(), shared.notes());
    }

    public String getTradeName() { return tradeName; }
    public String getCnpj() { return cnpj; }
    public String getDecisionMakerPhone() { return decisionMakerPhone; }
    public String getHrPhone() { return hrPhone; }
    public String getContactPhone() { return contactPhone; }
    public String getContactPerson() { return contactPerson; }
}
