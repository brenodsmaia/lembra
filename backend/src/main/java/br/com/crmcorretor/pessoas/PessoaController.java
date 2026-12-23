package br.com.crmcorretor.pessoas;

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
@RequestMapping("/api/pessoas")
@Transactional
class PessoaController {
    record PessoaResposta(Long id, String nome, String telefone, String telefone2, String nascimento, Situacao situacao,
                          LocalDate dataPlano, LocalDate ultimoContato, LocalDate proximoContato, String operadora, String plano) {}

    private final PessoaRepository pessoas;
    private final PeriodosService periodos;

    PessoaController(PessoaRepository pessoas, PeriodosService periodos) {
        this.pessoas = pessoas;
        this.periodos = periodos;
    }

    @GetMapping
    @Transactional(readOnly = true)
    Pagina<PessoaResposta> listar(@AuthenticationPrincipal CorretorLogado eu,
                                  @RequestParam(defaultValue = "") String busca, @RequestParam(defaultValue = "TODOS") Filtro filtro,
                                  @RequestParam(defaultValue = "0") int pagina) {
        int meses = periodos.doCorretor(eu.id()).mesesPessoas();
        var resultado = pessoas.buscar(eu.id(), busca, Textos.numerosDaBusca(busca), filtro.situacoes(), filtro.contatoAntesDe(meses),
                PageRequest.of(Math.max(pagina, 0), Pagina.TAMANHO));
        return Pagina.de(resultado, p -> resposta(p, meses));
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    PessoaResposta ver(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        return resposta(pessoas.doCorretor(id, eu.id()), eu);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PessoaResposta criar(@AuthenticationPrincipal CorretorLogado eu, @Valid @RequestBody PessoaDados dados) {
        return resposta(pessoas.save(new Pessoa(eu.id(), dados)), eu);
    }

    @PutMapping("/{id}")
    PessoaResposta alterar(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id, @Valid @RequestBody PessoaDados dados) {
        Pessoa pessoa = pessoas.doCorretor(id, eu.id());
        pessoa.atualizar(dados);
        return resposta(pessoa, eu);
    }

    @PutMapping("/{id}/ultimo-contato")
    PessoaResposta registrarContato(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id, @Valid @RequestBody NovaData nova) {
        Pessoa pessoa = pessoas.doCorretor(id, eu.id());
        pessoa.registrarContato(nova.data());
        return resposta(pessoa, eu);
    }

    @PutMapping("/{id}/parabens")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void darParabens(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        pessoas.doCorretor(id, eu.id()).darParabens();
    }

    @DeleteMapping("/{id}/parabens")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void desfazerParabens(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        pessoas.doCorretor(id, eu.id()).desfazerParabens();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void excluir(@AuthenticationPrincipal CorretorLogado eu, @PathVariable Long id) {
        pessoas.delete(pessoas.doCorretor(id, eu.id()));
    }

    private PessoaResposta resposta(Pessoa p, CorretorLogado eu) {
        return resposta(p, periodos.doCorretor(eu.id()).mesesPessoas());
    }

    private static PessoaResposta resposta(Pessoa p, int meses) {
        return new PessoaResposta(p.getId(), p.getNome(), p.getTelefone(), p.getTelefone2(), p.getNascimento(),
                p.getSituacao(), p.getDataPlano(), p.getUltimoContato(), p.proximoContato(meses), p.getOperadora(), p.getPlano());
    }
}
