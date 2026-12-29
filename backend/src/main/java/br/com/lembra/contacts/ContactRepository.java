package br.com.lembra.contacts;

import br.com.lembra.common.NotFoundException;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.NoRepositoryBean;

/** Every query takes the broker: nobody can see someone else's contacts. */
@NoRepositoryBean
public interface ContactRepository<T extends Contact> extends JpaRepository<T, Long> {
    Optional<T> findByIdAndBrokerId(Long id, Long brokerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<T> findForUpdateByIdAndBrokerId(Long id, Long brokerId);

    List<T> findByBrokerId(Long brokerId);

    boolean existsByBrokerId(Long brokerId);

    default T ofBroker(Long id, Long brokerId) {
        return findByIdAndBrokerId(id, brokerId).orElseThrow(NotFoundException::new);
    }

    /** Like ofBroker, but other changes to this record wait until the transaction ends. */
    default T lockedOfBroker(Long id, Long brokerId) {
        return findForUpdateByIdAndBrokerId(id, brokerId).orElseThrow(NotFoundException::new);
    }
}
