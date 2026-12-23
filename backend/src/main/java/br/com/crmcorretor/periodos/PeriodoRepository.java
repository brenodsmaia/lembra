package br.com.crmcorretor.periodos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface PeriodoRepository extends JpaRepository<Periodo, Long> {
    /** Cria ou altera em um só comando, para dois pedidos simultâneos não tentarem criar a mesma linha. */
    @Modifying
    @Transactional
    @Query(nativeQuery = true, value = """
            insert into periodo (corretor_id, meses_pessoas, meses_empresas) values (:corretorId, :pessoas, :empresas)
            on conflict (corretor_id) do update set meses_pessoas = excluded.meses_pessoas, meses_empresas = excluded.meses_empresas""")
    void gravar(Long corretorId, int pessoas, int empresas);
}
