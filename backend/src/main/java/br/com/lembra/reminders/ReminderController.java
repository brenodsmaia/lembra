package br.com.lembra.reminders;

import br.com.lembra.auth.LoggedInBroker;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reminders")
class ReminderController {
    private final ReminderService reminders;

    ReminderController(ReminderService reminders) { this.reminders = reminders; }

    @GetMapping
    ReminderIntervals get(@AuthenticationPrincipal LoggedInBroker me) { return reminders.ofBroker(me.id()); }

    @PutMapping
    ReminderIntervals save(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody ReminderIntervals updated) {
        return reminders.save(me.id(), updated);
    }
}
