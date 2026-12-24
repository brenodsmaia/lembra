package br.com.lembra.auth;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface BrokerRepository extends JpaRepository<Broker, Long> {
    Optional<Broker> findByEmail(String email);

    boolean existsByEmail(String email);
}
