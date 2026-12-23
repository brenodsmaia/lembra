package br.com.crmcorretor.periodos;

import org.springframework.stereotype.Service;

@Service
public class PeriodosService {
    private final PeriodoRepository repositorio;

    PeriodosService(PeriodoRepository repositorio) { this.repositorio = repositorio; }

    public Periodos doCorretor(Long corretorId) {
        return repositorio.findById(corretorId)
                .map(p -> new Periodos(p.mesesPessoas, p.mesesEmpresas)).orElse(Periodos.PADRAO);
    }

    Periodos salvar(Long corretorId, Periodos periodos) {
        repositorio.gravar(corretorId, periodos.mesesPessoas(), periodos.mesesEmpresas());
        return periodos;
    }
}
