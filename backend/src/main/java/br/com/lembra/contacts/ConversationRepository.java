package br.com.lembra.contacts;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/**
 * Every query takes the owner, already checked to be the logged-in broker's. The one of the two ids that is null
 * becomes "is null" in the query.
 */
interface ConversationRepository extends JpaRepository<Conversation, Long> {
    Optional<Conversation> findByIdAndPersonIdAndCompanyId(Long id, Long personId, Long companyId);

    long countByPersonIdAndCompanyId(Long personId, Long companyId);

    Page<Conversation> findByPersonIdAndCompanyIdOrderByTalkedOnDescIdDesc(Long personId, Long companyId, Pageable page);

    /** The newest one of each of these people and companies. */
    @Query(nativeQuery = true, value = """
            select distinct on (person_id, company_id) * from conversation
            where person_id in (:personIds) or company_id in (:companyIds)
            order by person_id, company_id, talked_on desc, id desc""")
    List<Conversation> latest(List<Long> personIds, List<Long> companyIds);
}
