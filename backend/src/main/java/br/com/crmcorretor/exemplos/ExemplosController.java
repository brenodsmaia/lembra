package br.com.crmcorretor.exemplos;

import br.com.crmcorretor.acesso.CorretorLogado;
import br.com.crmcorretor.comum.Calendario;
import br.com.crmcorretor.comum.RegraException;
import br.com.crmcorretor.comum.Situacao;
import br.com.crmcorretor.empresas.Empresa;
import br.com.crmcorretor.empresas.EmpresaDados;
import br.com.crmcorretor.empresas.EmpresaRepository;
import br.com.crmcorretor.pessoas.Pessoa;
import br.com.crmcorretor.pessoas.PessoaDados;
import br.com.crmcorretor.pessoas.PessoaRepository;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Cadastros fictícios para conhecer o sistema. Só funciona em conta vazia. */
@RestController
class ExemplosController {
    private final PessoaRepository pessoas;
    private final EmpresaRepository empresas;
    private final JdbcClient banco;

    ExemplosController(PessoaRepository pessoas, EmpresaRepository empresas, JdbcClient banco) {
        this.banco = banco;
        this.pessoas = pessoas;
        this.empresas = empresas;
    }

    @PostMapping("/api/exemplos")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void criar(@AuthenticationPrincipal CorretorLogado eu) {
        // Um pedido por vez para cada corretor: clicar duas vezes não duplica os exemplos.
        banco.sql("select id from corretor where id = :id for update").param("id", eu.id()).query(Long.class).optional();
        if (pessoas.existsByCorretorId(eu.id()) || empresas.existsByCorretorId(eu.id()))
            throw new RegraException("exemplos", "Os exemplos só podem ser criados em uma conta vazia.");
        LocalDate hoje = Calendario.hoje();
        pessoas.saveAll(List.of(
                pessoa(eu, 1, "Ana Souza", "Bradesco Saúde", "Top Nacional", hoje.minusMonths(2), hoje.minusMonths(2), hoje.plusDays(45)),
                pessoa(eu, 2, "Bruno Lima", "Porto Saúde", "Prata", hoje.minusMonths(14), hoje.minusMonths(3), hoje.plusDays(12)),
                pessoa(eu, 3, "Carla Mendes", null, null, null, hoje.minusDays(50), hoje.plusDays(3)),
                pessoa(eu, 4, "Diego Rocha", "Unimed", null, null, hoje, hoje)));
        empresas.saveAll(List.of(
                empresa(eu, 5, "Padaria Pão Dourado", "SulAmérica", "Especial", "EXEMPLO0000154", "Marta Dias", hoje.minusMonths(3), hoje.minusMonths(3), hoje.plusDays(6)),
                empresa(eu, 6, "Oficina Dois Irmãos", "Amil", "Empresarial", "EXEMPLO0000235", "Jorge Alves", hoje.minusMonths(10), hoje.minusMonths(4), hoje.plusDays(70)),
                empresa(eu, 7, "Clínica Sorriso Claro", null, null, "EXEMPLO0000316", "Paulo Reis", null, hoje.minusDays(80), hoje.plusDays(20)),
                empresa(eu, 8, "Escola Pequeno Mundo", "Bradesco Saúde", "Empresarial", "EXEMPLO0000405", "Lúcia Prado", hoje.minusDays(30), hoje.minusDays(30), hoje.plusDays(33))));
    }

    private static Pessoa pessoa(CorretorLogado eu, int n, String nome, String operadora, String plano, LocalDate dataPlano, LocalDate contato, LocalDate aniversario) {
        return new Pessoa(eu.id(), new PessoaDados(nome, fone(n), fone(n + 20), nascimento(n, aniversario), situacao(dataPlano), dataPlano, contato, operadora, plano));
    }

    private static Empresa empresa(CorretorLogado eu, int n, String nome, String operadora, String plano, String cnpj, String responsavel,
                                   LocalDate dataPlano, LocalDate contato, LocalDate aniversario) {
        return new Empresa(eu.id(), new EmpresaDados(nome, cnpj, fone(n), fone(n + 20), fone(n + 40), responsavel,
                nascimento(n, aniversario), situacao(dataPlano), dataPlano, contato, operadora, plano));
    }

    private static Situacao situacao(LocalDate plano) { return plano == null ? Situacao.POTENCIAL : Situacao.CLIENTE; }

    private static String fone(int n) { return "21900000%03d".formatted(n); }

    private static String nascimento(int n, LocalDate aniversario) {
        return aniversario.minusYears(30 + n).format(DateTimeFormatter.ofPattern("dd/MM/uuuu"));
    }
}
