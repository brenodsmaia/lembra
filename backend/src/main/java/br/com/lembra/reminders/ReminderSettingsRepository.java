package br.com.lembra.reminders;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface ReminderSettingsRepository extends JpaRepository<ReminderSettings, Long> {
    /** Creates or updates in one command, so two simultaneous requests do not both try to create the row. */
    @Modifying
    @Transactional
    @Query(nativeQuery = true, value = """
            insert into reminder_settings (broker_id, person_months, company_months) values (:brokerId, :personMonths, :companyMonths)
            on conflict (broker_id) do update set person_months = excluded.person_months, company_months = excluded.company_months""")
    void save(Long brokerId, int personMonths, int companyMonths);
}
