package br.com.lembra.people;

import br.com.lembra.contacts.ContactRepository;
import br.com.lembra.contacts.Status;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;

public interface PersonRepository extends ContactRepository<Person> {
    @Query("""
            select p from Person p where p.brokerId = :brokerId
              and p.status in :statuses and ((p.returnDate is null and p.lastContact < :lastContactBefore) or p.returnDate < :returnBefore)
              and (function('matches_search', concat(p.name, ' ', coalesce(p.insurer, ''), ' ', coalesce(p.plan, '')), :text) = true
                   or (:digits <> '' and (p.phone like concat('%', :digits, '%') or p.phone2 like concat('%', :digits, '%'))))
            order by lower(p.name), p.id""")
    Page<Person> search(Long brokerId, String text, String digits, List<Status> statuses, LocalDate lastContactBefore,
            LocalDate returnBefore, Pageable page);
}
