package br.com.lembra.samples;

import br.com.lembra.auth.LoggedInBroker;
import br.com.lembra.common.CalendarRules;
import br.com.lembra.common.RuleException;
import br.com.lembra.companies.Company;
import br.com.lembra.companies.CompanyData;
import br.com.lembra.companies.CompanyRepository;
import br.com.lembra.contacts.Status;
import br.com.lembra.people.Person;
import br.com.lembra.people.PersonData;
import br.com.lembra.people.PersonRepository;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Made-up contacts to try the system. Only works on an empty account. */
@RestController
class SampleController {
    private final PersonRepository people;
    private final CompanyRepository companies;
    private final JdbcClient db;

    SampleController(PersonRepository people, CompanyRepository companies, JdbcClient db) {
        this.db = db;
        this.people = people;
        this.companies = companies;
    }

    @PostMapping("/api/samples")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void create(@AuthenticationPrincipal LoggedInBroker me) {
        // One request at a time per broker: clicking twice does not duplicate the samples.
        db.sql("select id from broker where id = :id for update").param("id", me.id()).query(Long.class).optional();
        if (people.existsByBrokerId(me.id()) || companies.existsByBrokerId(me.id()))
            throw new RuleException("samples", "Os exemplos só podem ser criados em uma conta vazia.");
        LocalDate today = CalendarRules.today();
        people.saveAll(List.of(
                person(me, 1, "Ana Souza", "Bradesco Saúde", "Top Nacional", today.minusMonths(2), today.minusMonths(2), today.plusDays(45)),
                person(me, 2, "Bruno Lima", "Porto Saúde", "Prata", today.minusMonths(14), today.minusMonths(3), today.plusDays(12)),
                person(me, 3, "Carla Mendes", null, null, null, today.minusDays(50), today.plusDays(3)),
                person(me, 4, "Diego Rocha", "Unimed", null, null, today, today)));
        companies.saveAll(List.of(
                company(me, 5, "Padaria Pão Dourado", "SulAmérica", "Especial", "EXEMPLO0000154", "Marta Dias", today.minusMonths(3), today.minusMonths(3), today.plusDays(6)),
                company(me, 6, "Oficina Dois Irmãos", "Amil", "Empresarial", "EXEMPLO0000235", "Jorge Alves", today.minusMonths(10), today.minusMonths(4), today.plusDays(70)),
                company(me, 7, "Clínica Sorriso Claro", null, null, "EXEMPLO0000316", "Paulo Reis", null, today.minusDays(80), today.plusDays(20)),
                company(me, 8, "Escola Pequeno Mundo", "Bradesco Saúde", "Empresarial", "EXEMPLO0000405", "Lúcia Prado", today.minusDays(30), today.minusDays(30), today.plusDays(33))));
    }

    private static Person person(LoggedInBroker me, int n, String name, String insurer, String plan, LocalDate planDate, LocalDate contact, LocalDate birthday) {
        return new Person(me.id(), new PersonData(name, phone(n), phone(n + 20), birthDate(n, birthday), status(planDate), planDate, contact, insurer, plan, null));
    }

    private static Company company(LoggedInBroker me, int n, String name, String insurer, String plan, String cnpj, String contactPerson,
                                   LocalDate planDate, LocalDate contact, LocalDate birthday) {
        return new Company(me.id(), new CompanyData(name, cnpj, phone(n), phone(n + 20), phone(n + 40), contactPerson,
                birthDate(n, birthday), status(planDate), planDate, contact, insurer, plan, null));
    }

    private static Status status(LocalDate plan) { return plan == null ? Status.LEAD : Status.CLIENT; }

    private static String phone(int n) { return "21900000%03d".formatted(n); }

    private static String birthDate(int n, LocalDate birthday) {
        return birthday.minusYears(30 + n).format(DateTimeFormatter.ofPattern("dd/MM/uuuu"));
    }
}
