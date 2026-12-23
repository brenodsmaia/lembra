package br.com.crmcorretor.acesso;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface CorretorRepository extends JpaRepository<Corretor, Long> {
    Optional<Corretor> findByEmail(String email);

    boolean existsByEmail(String email);
}
