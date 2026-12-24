package br.com.lembra.reminders;

import org.springframework.stereotype.Service;

@Service
public class ReminderService {
    private final ReminderSettingsRepository repository;

    ReminderService(ReminderSettingsRepository repository) { this.repository = repository; }

    public ReminderIntervals ofBroker(Long brokerId) {
        return repository.findById(brokerId)
                .map(s -> new ReminderIntervals(s.personMonths, s.companyMonths)).orElse(ReminderIntervals.DEFAULT);
    }

    ReminderIntervals save(Long brokerId, ReminderIntervals reminders) {
        repository.save(brokerId, reminders.personMonths(), reminders.companyMonths());
        return reminders;
    }
}
