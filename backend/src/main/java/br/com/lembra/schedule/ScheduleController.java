package br.com.lembra.schedule;

import br.com.lembra.auth.LoggedInBroker;
import br.com.lembra.common.CalendarRules;
import br.com.lembra.common.RuleException;
import br.com.lembra.companies.Company;
import br.com.lembra.companies.CompanyRepository;
import br.com.lembra.contacts.Contact;
import br.com.lembra.people.Person;
import br.com.lembra.people.PersonRepository;
import br.com.lembra.reminders.ReminderIntervals;
import br.com.lembra.reminders.ReminderService;
import br.com.lembra.schedule.Task.Phone;
import br.com.lembra.schedule.Task.Source;
import br.com.lembra.schedule.Task.Type;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Merges follow-ups and birthdays of people and companies into one list of tasks per day. */
@RestController
class ScheduleController {
    record Schedule(LocalDate today, boolean noContacts, List<Task> tasks) {}

    private static final Comparator<Task> ORDER = Comparator.comparing(Task::date).thenComparing(Task::type)
            .thenComparing(Task::overdueSince, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Task::title, String.CASE_INSENSITIVE_ORDER);

    private final PersonRepository people;
    private final CompanyRepository companies;
    private final ReminderService reminders;

    ScheduleController(PersonRepository people, CompanyRepository companies, ReminderService reminders) {
        this.people = people;
        this.companies = companies;
        this.reminders = reminders;
    }

    @GetMapping("/api/schedule")
    @Transactional(readOnly = true)
    Schedule get(@AuthenticationPrincipal LoggedInBroker me, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        long days = ChronoUnit.DAYS.between(from, to);
        if (days < 0 || days > 62) throw new RuleException("to", "Consulte no máximo dois meses por vez.");
        LocalDate today = CalendarRules.today();
        if (to.isAfter(today.plusYears(100))) throw new RuleException("to", "Escolha uma data mais próxima."); // repetitions are computed one by one
        ReminderIntervals intervals = reminders.ofBroker(me.id());
        List<Person> myPeople = people.findByBrokerId(me.id());
        List<Company> myCompanies = companies.findByBrokerId(me.id());

        List<Task> tasks = new ArrayList<>();
        for (Person x : myPeople)
            addTasks(tasks, x, Source.PERSON, intervals.personMonths(), x.getName(), x.getName(), null, today, from, to);
        for (Company x : myCompanies) {
            String contactPerson = x.getContactPerson() != null ? x.getContactPerson() : "Responsável";
            addTasks(tasks, x, Source.COMPANY, intervals.companyMonths(), x.getTradeName(), contactPerson, x.getTradeName(), today, from, to);
        }
        tasks.sort(ORDER);
        return new Schedule(today, myPeople.isEmpty() && myCompanies.isEmpty(), tasks);
    }

    private static void addTasks(List<Task> tasks, Contact c, Source source, int months, String name,
                                 String birthdayPerson, String company, LocalDate today, LocalDate from, LocalDate to) {
        LocalDate next = c.nextContact(months);
        for (LocalDate day : CalendarRules.followUpsBetween(next, months, today, from, to))
            tasks.add(task(day, Type.FOLLOW_UP, source, c, name, null, day.equals(today) && next.isBefore(today) ? next : null));
        for (LocalDate day : CalendarRules.birthdaysBetween(c.getBirthDate(), c.getCongratulatedYear(), today, from, to))
            tasks.add(task(day, Type.BIRTHDAY, source, c, birthdayPerson, company, null));
    }

    private static Task task(LocalDate day, Type type, Source source, Contact c, String title, String company, LocalDate overdueSince) {
        return new Task(day, type, source, c.getId(), title, company, c instanceof Company x ? x.getContactPerson() : null, c.getStatus(), c.getPlanDate(), c.getLastContact(),
                overdueSince, c.getInsurer(), c.getPlan(),
                type == Type.BIRTHDAY ? age(c.getBirthDate(), day) : null, phones(c));
    }

    private static Integer age(String birthDate, LocalDate day) {
        Integer year = CalendarRules.yearOf(birthDate);
        return year == null || year >= day.getYear() ? null : day.getYear() - year;
    }

    private static List<Phone> phones(Contact c) {
        Stream<Phone> all = switch (c) {
            case Person person -> Stream.of(new Phone("Telefone", person.getPhone()), new Phone("Telefone 2", person.getPhone2()));
            case Company company -> Stream.of(new Phone("Decisor", company.getDecisionMakerPhone()), new Phone("RH", company.getHrPhone()),
                    new Phone("Contato", company.getContactPhone()));
            default -> Stream.empty();
        };
        return all.filter(p -> p.number() != null).toList();
    }
}
