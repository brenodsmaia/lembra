package br.com.crmcorretor.empresas;

import br.com.crmcorretor.comum.CadastroRepository;
import br.com.crmcorretor.comum.Situacao;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;

public interface EmpresaRepository extends CadastroRepository<Empresa> {
    @Query("""
            select e from Empresa e where e.corretorId = :corretorId
              and e.situacao in :situacoes and e.ultimoContato < :contatoAntesDe
              and (function('busca_em', concat(e.nomeFantasia, ' ', coalesce(e.responsavel, ''), ' ', coalesce(e.operadora, ''), ' ', coalesce(e.plano, '')), :texto) = true
                   or (:cnpj <> '' and e.cnpj like concat('%', :cnpj, '%'))
                   or (:numeros <> '' and (e.telefoneDecisor like concat('%', :numeros, '%')
                        or e.telefoneRh like concat('%', :numeros, '%') or e.telefoneContato like concat('%', :numeros, '%'))))
            order by lower(e.nomeFantasia), e.id""")
    Page<Empresa> buscar(Long corretorId, String texto, String cnpj, String numeros, List<Situacao> situacoes, LocalDate contatoAntesDe, Pageable pagina);
}
