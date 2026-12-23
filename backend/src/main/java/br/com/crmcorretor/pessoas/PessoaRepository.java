package br.com.crmcorretor.pessoas;

import br.com.crmcorretor.comum.CadastroRepository;
import br.com.crmcorretor.comum.Situacao;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;

public interface PessoaRepository extends CadastroRepository<Pessoa> {
    @Query("""
            select p from Pessoa p where p.corretorId = :corretorId
              and p.situacao in :situacoes and p.ultimoContato < :contatoAntesDe
              and (function('busca_em', concat(p.nome, ' ', coalesce(p.operadora, ''), ' ', coalesce(p.plano, '')), :texto) = true
                   or (:numeros <> '' and (p.telefone like concat('%', :numeros, '%') or p.telefone2 like concat('%', :numeros, '%'))))
            order by lower(p.nome), p.id""")
    Page<Pessoa> buscar(Long corretorId, String texto, String numeros, List<Situacao> situacoes, LocalDate contatoAntesDe, Pageable pagina);
}
