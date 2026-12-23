package br.com.crmcorretor.agenda;

import br.com.crmcorretor.acesso.CorretorLogado;
import br.com.crmcorretor.agenda.Tarefa.Fone;
import br.com.crmcorretor.agenda.Tarefa.Origem;
import br.com.crmcorretor.agenda.Tarefa.Tipo;
import br.com.crmcorretor.comum.Cadastro;
import br.com.crmcorretor.comum.Calendario;
import br.com.crmcorretor.comum.RegraException;
import br.com.crmcorretor.empresas.Empresa;
import br.com.crmcorretor.empresas.EmpresaRepository;
import br.com.crmcorretor.periodos.Periodos;
import br.com.crmcorretor.periodos.PeriodosService;
import br.com.crmcorretor.pessoas.Pessoa;
import br.com.crmcorretor.pessoas.PessoaRepository;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Junta contatos e aniversários de pessoas e empresas em uma lista de tarefas por dia. */
@RestController
class AgendaController {
    record Agenda(LocalDate hoje, boolean semCadastros, List<Tarefa> tarefas) {}

    private static final Comparator<Tarefa> ORDEM = Comparator.comparing(Tarefa::data).thenComparing(Tarefa::tipo)
            .thenComparing(Tarefa::atrasadoDesde, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Tarefa::titulo, String.CASE_INSENSITIVE_ORDER);

    private final PessoaRepository pessoas;
    private final EmpresaRepository empresas;
    private final PeriodosService periodos;

    AgendaController(PessoaRepository pessoas, EmpresaRepository empresas, PeriodosService periodos) {
        this.pessoas = pessoas;
        this.empresas = empresas;
        this.periodos = periodos;
    }

    @GetMapping("/api/agenda")
    @Transactional(readOnly = true)
    Agenda ver(@AuthenticationPrincipal CorretorLogado eu, @RequestParam LocalDate de, @RequestParam LocalDate ate) {
        long dias = ChronoUnit.DAYS.between(de, ate);
        if (dias < 0 || dias > 62) throw new RegraException("ate", "Consulte no máximo dois meses por vez.");
        LocalDate hoje = Calendario.hoje();
        if (ate.isAfter(hoje.plusYears(100))) throw new RegraException("ate", "Escolha uma data mais próxima."); // as repetições são calculadas uma a uma
        Periodos p = periodos.doCorretor(eu.id());
        List<Pessoa> minhasPessoas = pessoas.findByCorretorId(eu.id());
        List<Empresa> minhasEmpresas = empresas.findByCorretorId(eu.id());

        List<Tarefa> tarefas = new ArrayList<>();
        for (Pessoa x : minhasPessoas)
            adicionar(tarefas, x, Origem.PESSOA, p.mesesPessoas(), x.getNome(), x.getNome(), null, hoje, de, ate);
        for (Empresa x : minhasEmpresas) {
            String responsavel = x.getResponsavel() != null ? x.getResponsavel() : "Responsável";
            adicionar(tarefas, x, Origem.EMPRESA, p.mesesEmpresas(), x.getNomeFantasia(), responsavel, x.getNomeFantasia(), hoje, de, ate);
        }
        tarefas.sort(ORDEM);
        return new Agenda(hoje, minhasPessoas.isEmpty() && minhasEmpresas.isEmpty(), tarefas);
    }

    private static void adicionar(List<Tarefa> tarefas, Cadastro c, Origem origem, int meses, String nome,
                                  String aniversariante, String empresa, LocalDate hoje, LocalDate de, LocalDate ate) {
        LocalDate proximo = c.proximoContato(meses);
        for (LocalDate dia : Calendario.contatosEntre(proximo, meses, hoje, de, ate))
            tarefas.add(tarefa(dia, Tipo.CONTATO, origem, c, nome, null, dia.equals(hoje) && proximo.isBefore(hoje) ? proximo : null));
        for (LocalDate dia : Calendario.aniversariosEntre(c.getNascimento(), c.getParabensAno(), hoje, de, ate))
            tarefas.add(tarefa(dia, Tipo.ANIVERSARIO, origem, c, aniversariante, empresa, null));
    }

    private static Tarefa tarefa(LocalDate dia, Tipo tipo, Origem origem, Cadastro c, String titulo, String empresa, LocalDate atraso) {
        return new Tarefa(dia, tipo, origem, c.getId(), titulo, empresa, c instanceof Empresa e ? e.getResponsavel() : null, c.getSituacao(), c.getDataPlano(), c.getUltimoContato(),
                atraso, c.getOperadora(), c.getPlano(),
                tipo == Tipo.ANIVERSARIO ? idade(c.getNascimento(), dia) : null, telefones(c));
    }

    private static Integer idade(String nascimento, LocalDate dia) {
        Integer ano = Calendario.anoDe(nascimento);
        return ano == null || ano >= dia.getYear() ? null : dia.getYear() - ano;
    }

    private static List<Fone> telefones(Cadastro c) {
        Stream<Fone> todos = switch (c) {
            case Pessoa p -> Stream.of(new Fone("Telefone", p.getTelefone()), new Fone("Telefone 2", p.getTelefone2()));
            case Empresa e -> Stream.of(new Fone("Decisor", e.getTelefoneDecisor()), new Fone("RH", e.getTelefoneRh()),
                    new Fone("Contato", e.getTelefoneContato()));
            default -> Stream.empty();
        };
        return todos.filter(f -> f.numero() != null).toList();
    }
}
