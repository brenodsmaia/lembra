package br.com.lembra.people;

import br.com.lembra.auth.LoggedInBroker;
import br.com.lembra.common.ConflictException;
import br.com.lembra.common.PageResult;
import br.com.lembra.common.Texts;
import br.com.lembra.contacts.ContactDate;
import br.com.lembra.contacts.ContactFilter;
import br.com.lembra.contacts.ContactMerge;
import br.com.lembra.contacts.Conversations;
import br.com.lembra.contacts.ReturnChange;
import br.com.lembra.contacts.Status;
import br.com.lembra.reminders.ReminderService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.Map;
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
@RequestMapping("/api/people")
@Transactional
class PersonController {
    record PersonResponse(Long id, String name, String phone, String phone2, String birthDate, Status status,
                          LocalDate planDate, LocalDate lastContact, LocalDate nextContact, String insurer, String plan, String notes, LocalDate returnDate) {}

    private final PersonRepository people;
    private final ReminderService reminders;
    private final Conversations conversations;

    PersonController(PersonRepository people, ReminderService reminders, Conversations conversations) {
        this.people = people;
        this.reminders = reminders;
        this.conversations = conversations;
    }

    @GetMapping
    @Transactional(readOnly = true)
    PageResult<PersonResponse> list(@AuthenticationPrincipal LoggedInBroker me,
                                    @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "ALL") ContactFilter filter,
                                    @RequestParam(defaultValue = "0") int page) {
        int months = reminders.ofBroker(me.id()).personMonths();
        var result = people.search(me.id(), search, Texts.searchDigits(search), filter.statuses(), filter.lastContactBefore(months),
                filter.returnBefore(), PageResult.request(page));
        return PageResult.from(result, p -> toResponse(p, months));
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    PersonResponse get(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        return toResponse(people.ofBroker(id, me.id()), me);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PersonResponse create(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody PersonData data) {
        return toResponse(people.save(new Person(me.id(), data)), me);
    }

    @PutMapping("/{id}")
    PersonResponse update(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @Valid @RequestBody PersonData data) {
        Person person = people.lockedOfBroker(id, me.id());
        if (data.base() != null) { // without it (a tab opened before this existed), everything sent is saved
            var merge = new ContactMerge();
            data = person.merge(data, merge);
            if (!merge.conflicts().isEmpty()) throw new ConflictException(merge.conflicts(), toResponse(person, me));
        }
        person.update(data);
        return toResponse(person, me);
    }

    @PutMapping("/{id}/last-contact")
    PersonResponse logContact(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @Valid @RequestBody ContactDate request) {
        Person person = people.lockedOfBroker(id, me.id());
        person.replaceLastContact(request.date());
        return toResponse(person, me);
    }

    @PutMapping("/{id}/return")
    PersonResponse changeReturn(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @RequestBody ReturnChange change) {
        Person person = people.lockedOfBroker(id, me.id());
        if (!person.changeReturn(change)) throw new ConflictException(Map.of(), toResponse(person, me));
        return toResponse(person, me);
    }

    @PostMapping("/{id}/return/undo")
    PersonResponse undoReturn(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @RequestBody ReturnChange change) {
        Person person = people.lockedOfBroker(id, me.id());
        if (!person.undoReturn(change)) throw new ConflictException(Map.of(), toResponse(person, me));
        return toResponse(person, me);
    }

    @PostMapping("/{id}/conversations")
    Conversations.Logged<PersonResponse> talk(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id,
            @Valid @RequestBody Conversations.Request request) {
        return conversations.log(people.lockedOfBroker(id, me.id()), request, p -> toResponse(p, me));
    }

    @PostMapping("/{id}/conversations/undo")
    PersonResponse undoTalk(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id,
            @Valid @RequestBody Conversations.Undo request) {
        Person person = people.lockedOfBroker(id, me.id());
        conversations.undo(person, request);
        return toResponse(person, me);
    }

    @GetMapping("/{id}/conversations")
    @Transactional(readOnly = true)
    PageResult<Conversations.Item> talks(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page) {
        return conversations.page(people.ofBroker(id, me.id()), page);
    }

    @PutMapping("/{id}/conversations/{conversationId}")
    Conversations.Item correctTalk(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @PathVariable Long conversationId,
            @Valid @RequestBody Conversations.Correction request) {
        return conversations.correct(people.lockedOfBroker(id, me.id()), conversationId, request);
    }

    @DeleteMapping("/{id}/conversations/{conversationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteTalk(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id, @PathVariable Long conversationId) {
        conversations.delete(people.ofBroker(id, me.id()), conversationId);
    }

    @PutMapping("/{id}/congratulations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void congratulate(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        people.ofBroker(id, me.id()).congratulate();
    }

    @DeleteMapping("/{id}/congratulations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void undoCongratulations(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        people.ofBroker(id, me.id()).undoCongratulations();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal LoggedInBroker me, @PathVariable Long id) {
        people.delete(people.ofBroker(id, me.id()));
    }

    private PersonResponse toResponse(Person p, LoggedInBroker me) {
        return toResponse(p, reminders.ofBroker(me.id()).personMonths());
    }

    private static PersonResponse toResponse(Person p, int months) {
        return new PersonResponse(p.getId(), p.getName(), p.getPhone(), p.getPhone2(), p.getBirthDate(),
                p.getStatus(), p.getPlanDate(), p.getLastContact(), p.nextContact(months), p.getInsurer(), p.getPlan(), p.getNotes(), p.getReturnDate());
    }
}
