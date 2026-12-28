package br.com.lembra.imports;

import br.com.lembra.common.RuleException;
import br.com.lembra.common.Texts;
import br.com.lembra.companies.Company;
import br.com.lembra.companies.CompanyRepository;
import br.com.lembra.contacts.Contact;
import br.com.lembra.people.Person;
import br.com.lembra.people.PersonRepository;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reviews and saves rows with the same rules as contacts created one by one. */
@Service
class ImportService {
    /** "duplicate" warns that a contact with the same phone or CNPJ exists; it does not block saving. */
    record RowReview(Map<String, String> errors, String duplicate) {}

    record ImportResult(int saved, List<RowReview> reviews) {}

    private final PersonRepository people;
    private final CompanyRepository companies;
    private final Validator validator;

    ImportService(PersonRepository people, CompanyRepository companies, Validator validator) {
        this.people = people;
        this.companies = companies;
        this.validator = validator;
    }

    @Transactional(readOnly = true)
    ImportResult review(Long brokerId, List<ImportRow> rows) {
        return new ImportResult(0, review(brokerId, rows, new ArrayList<>()));
    }

    /** Saves all or nothing: if any row has an error, returns the review without saving. */
    @Transactional
    ImportResult save(Long brokerId, List<ImportRow> rows) {
        List<Contact> ready = new ArrayList<>();
        List<RowReview> reviews = review(brokerId, rows, ready);
        if (ready.size() < rows.size()) return new ImportResult(0, reviews);
        for (Contact c : ready) {
            if (c instanceof Person person) people.save(person);
            else if (c instanceof Company company) companies.save(company);
        }
        return new ImportResult(ready.size(), reviews);
    }

    private List<RowReview> review(Long brokerId, List<ImportRow> rows, List<Contact> ready) {
        Set<String> existing = new HashSet<>();
        people.findByBrokerId(brokerId).forEach(p -> existing.addAll(keys(p)));
        companies.findByBrokerId(brokerId).forEach(c -> existing.addAll(keys(c)));
        Set<String> inThisList = new HashSet<>();
        List<RowReview> reviews = new ArrayList<>();
        for (ImportRow row : rows) {
            Map<String, String> errors = new LinkedHashMap<>();
            String duplicate = null;
            try {
                Contact contact = row.type() == ImportRow.Type.COMPANY ? company(brokerId, row, errors) : person(brokerId, row, errors);
                if (contact != null) {
                    List<String> keys = keys(contact);
                    if (keys.stream().anyMatch(existing::contains)) duplicate = "Já está cadastrado";
                    else if (keys.stream().anyMatch(inThisList::contains)) duplicate = "Repetido nesta lista";
                    inThisList.addAll(keys);
                    ready.add(contact);
                }
            } catch (RuleException e) {
                errors.put(e.getField(), e.getMessage());
            }
            reviews.add(new RowReview(errors, duplicate));
        }
        return reviews;
    }

    private Person person(Long brokerId, ImportRow row, Map<String, String> errors) {
        var data = row.toPerson();
        return isValid(data, errors) ? new Person(brokerId, data) : null;
    }

    private Company company(Long brokerId, ImportRow row, Map<String, String> errors) {
        var data = row.toCompany();
        return isValid(data, errors) ? new Company(brokerId, data) : null;
    }

    private <T> boolean isValid(T data, Map<String, String> errors) {
        for (ConstraintViolation<T> v : validator.validate(data)) {
            String field = v.getPropertyPath().toString();
            errors.putIfAbsent(field.equals("tradeName") ? "name" : field, v.getMessage());
        }
        return errors.isEmpty();
    }

    private static List<String> keys(Contact c) {
        List<String> keys = new ArrayList<>();
        if (c instanceof Person p) {
            keys.add("tel " + p.getPhone());
            if (Texts.blankToNull(p.getPhone2()) != null) keys.add("tel " + p.getPhone2());
        } else if (c instanceof Company company) keys.add("cnpj " + company.getCnpj());
        return keys;
    }
}
