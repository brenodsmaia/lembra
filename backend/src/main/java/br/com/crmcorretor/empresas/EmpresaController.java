package br.com.crmcorretor.empresas;

import br.com.crmcorretor.acesso.CorretorLogado;
import br.com.crmcorretor.comum.Filtro;
import br.com.crmcorretor.comum.NovaData;
import br.com.crmcorretor.comum.Pagina;
import br.com.crmcorretor.comum.Situacao;
import br.com.crmcorretor.comum.Textos;
import br.com.crmcorretor.periodos.PeriodosService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/empresas")
@Transactional
class EmpresaController {
    record EmpresaResposta(Long id, String nomeFantasia, String cnpj, String telefoneDecisor, String telefoneRh,
                           String telefoneContato, String responsavel, String nascimento, Situacao situacao,
                          LocalDate dataPlano, LocalDate ultimoContato, LocalDate proximoContato, String operadora, String plano) {}

    private final EmpresaRepository empresas;
    private final PeriodosService periodos;

    EmpresaController(EmpresaRepository empresas, PeriodosService periodos) {
        this.empresas = empresas;
        this.periodos = periodos;
    }

    @GetMapping
    @Transactional(readOnly = true)
    Pagina<EmpresaResposta> listar(@AuthenticationPrincipal CorretorLogado eu,
                                  @RequestParam(defaultValue = "") String busca, @RequestParam(defaultValue = "TODOS") Filtro filtro,
                                  @RequestParam(defaultValue = "0") int pagina) {
        int meses = periodos.doCorretor(eu.id()).mesesEmpresas();
        var resultado = empresas.buscar(eu.id(), busca, busca.matches(".*\\d.*") ? Textos.cnpj(busca) : "", Textos.numerosDaBusca(busca), filtro.situacoes(), filtro.contatoAntesDe(meses),
                PageRequest.of(Math.max(pagina, 0), Pagina.TAMANHO));
        return Pagina.de(resultado, e -> resposta(e, meses));
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    EmpresaResposta ver(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        return resposta(empresas.doCorretor(id, eu.id()), eu);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    EmpresaResposta criar(@AuthenticationPrincipal CorretorLogado eu, @Valid @RequestBody EmpresaDados dados) {
        return resposta(empresas.save(new Empresa(eu.id(), dados)), eu);
    }

    @PutMapping("/{id}")
    EmpresaResposta alterar(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id, @Valid @RequestBody EmpresaDados dados) {
        Empresa empresa = empresas.doCorretor(id, eu.id());
        empresa.atualizar(dados);
        return resposta(empresa, eu);
    }

    @PutMapping("/{id}/ultimo-contato")
    EmpresaResposta registrarContato(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id, @Valid @RequestBody NovaData nova) {
        Empresa empresa = empresas.doCorretor(id, eu.id());
        empresa.registrarContato(nova.data());
        return resposta(empresa, eu);
    }

    @PutMapping("/{id}/parabens")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void darParabens(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        empresas.doCorretor(id, eu.id()).darParabens();
    }

    @DeleteMapping("/{id}/parabens")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void desfazerParabens(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        empresas.doCorretor(id, eu.id()).desfazerParabens();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void excluir(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        empresas.delete(empresas.doCorretor(id, eu.id()));
    }

    private EmpresaResposta resposta(Empresa e, CorretorLogado eu) {
        return resposta(e, periodos.doCorretor(eu.id()).mesesEmpresas());
    }

    private static EmpresaResposta resposta(Empresa e, int meses) {
        return new EmpresaResposta(e.getId(), e.getNomeFantasia(), e.getCnpj(), e.getTelefoneDecisor(), e.getTelefoneRh(),
                e.getTelefoneContato(), e.getResponsavel(), e.getNascimento(),
                e.getSituacao(), e.getDataPlano(), e.getUltimoContato(), e.proximoContato(meses), e.getOperadora(), e.getPlano());
    }
}
