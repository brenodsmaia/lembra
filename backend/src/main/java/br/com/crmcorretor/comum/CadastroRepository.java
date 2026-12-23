package br.com.crmcorretor.comum;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.NoRepositoryBean;

/** Toda consulta recebe o corretor: ninguém enxerga o cadastro de outro. */
@NoRepositoryBean
public interface CadastroRepository<T extends Cadastro> extends JpaRepository<T, Long> {
    Optional<T> findByIdAndCorretorId(Long id, Long corretorId);

    List<T> findByCorretorId(Long corretorId);

    boolean existsByCorretorId(Long corretorId);

    default T doCorretor(Long id, Long corretorId) {
        return findByIdAndCorretorId(id, corretorId).orElseThrow(NaoEncontradoException::new);
    }
}
