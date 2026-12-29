package br.com.lembra.companies;

import br.com.lembra.contacts.ContactRepository;
import br.com.lembra.contacts.Status;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;

public interface CompanyRepository extends ContactRepository<Company> {
    @Query("""
            select c from Company c where c.brokerId = :brokerId
              and c.status in :statuses and ((c.returnDate is null and c.lastContact < :lastContactBefore) or c.returnDate < :returnBefore)
              and (function('matches_search', concat(c.tradeName, ' ', coalesce(c.contactPerson, ''), ' ', coalesce(c.insurer, ''), ' ', coalesce(c.plan, '')), :text) = true
                   or (:cnpj <> '' and c.cnpj like concat('%', :cnpj, '%'))
                   or (:digits <> '' and (c.decisionMakerPhone like concat('%', :digits, '%')
                        or c.hrPhone like concat('%', :digits, '%') or c.contactPhone like concat('%', :digits, '%'))))
            order by lower(c.tradeName), c.id""")
    Page<Company> search(Long brokerId, String text, String cnpj, String digits, List<Status> statuses, LocalDate lastContactBefore,
            LocalDate returnBefore, Pageable page);
}
