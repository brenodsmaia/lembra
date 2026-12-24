package br.com.lembra.companies;

import br.com.lembra.auth.LoggedInBroker;
import br.com.lembra.common.ContactDate;
import br.com.lembra.common.ContactFilter;
import br.com.lembra.common.PageResult;
import br.com.lembra.common.Status;
import br.com.lembra.common.Texts;
import br.com.lembra.reminders.ReminderService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/companies")
@Transactional
class CompanyController {
    record CompanyResponse(Long id, String tradeName, String cnpj, String decisionMakerPhone, String hrPhone,
                           String contactPhone, String contactPerson, String birthDate, Status status,
                           LocalDate planDate, LocalDate lastContact, LocalDate nextContact, String insurer, String plan) {}

    private final CompanyRepository companies;
    private final ReminderService reminders;

    CompanyController(CompanyRepository companies, ReminderService reminders) {
        this.companies = companies;
        this.reminders = reminders;
    }

    @GetMapping
    @Transactional(readOnly = true)
    PageResult<CompanyResponse> list(@AuthenticationPrincipal LoggedInBroker me,
                                     @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "ALL") ContactFilter filter,
                                     @RequestParam(defaultValue = "0") int page) {
        int months = reminders.ofBroker(me.id()).companyMonths();
        var result = companies.search(me.id(), search, search.matches(".*\\d.*") ? Texts.cnpj(search) : "", Texts.searchDigits(search), filter.statuses(), filter.lastContactBefore(months),
                PageRequest.of(Math.max(page, 0), PageResult.SIZE));
        return PageResult.from(result, c -> toResponse(c, months));
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    CompanyResponse get(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        return toResponse(companies.ofBroker(id, me.id()), me);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    CompanyResponse create(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody CompanyData data) {
        return toResponse(companies.save(new Company(me.id(), data)), me);
    }

    @PutMapping("/{id}")
    CompanyResponse update(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @Valid @RequestBody CompanyData data) {
        Company company = companies.ofBroker(id, me.id());
        company.update(data);
        return toResponse(company, me);
    }

    @PutMapping("/{id}/last-contact")
    CompanyResponse logContact(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @Valid @RequestBody ContactDate request) {
        Company company = companies.ofBroker(id, me.id());
        company.logContact(request.date());
        return toResponse(company, me);
    }

    @PutMapping("/{id}/congratulations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void congratulate(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        companies.ofBroker(id, me.id()).congratulate();
    }

    @DeleteMapping("/{id}/congratulations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void undoCongratulations(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        companies.ofBroker(id, me.id()).undoCongratulations();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        companies.delete(companies.ofBroker(id, me.id()));
    }

    private CompanyResponse toResponse(Company c, LoggedInBroker me) {
        return toResponse(c, reminders.ofBroker(me.id()).companyMonths());
    }

    private static CompanyResponse toResponse(Company c, int months) {
        return new CompanyResponse(c.getId(), c.getTradeName(), c.getCnpj(), c.getDecisionMakerPhone(), c.getHrPhone(),
                c.getContactPhone(), c.getContactPerson(), c.getBirthDate(),
                c.getStatus(), c.getPlanDate(), c.getLastContact(), c.nextContact(months), c.getInsurer(), c.getPlan());
    }
}
