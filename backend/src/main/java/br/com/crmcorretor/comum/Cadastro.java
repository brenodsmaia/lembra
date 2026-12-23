package br.com.crmcorretor.comum;

import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import java.time.LocalDate;
import java.util.Objects;

/**
 * O que Pessoa e Empresa têm em comum: dono, situação e acompanhamento.
 * Não é uma tabela: cada classe filha grava estas colunas na sua própria tabela.
 */
@MappedSuperclass
public abstract class Cadastro {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, updatable = false)
    private Long corretorId;
    @Enumerated(EnumType.STRING)
    private Situacao situacao;
    private LocalDate dataPlano;
    private LocalDate ultimoContato;
    private String nascimento;
    private Integer parabensAno;
    private String operadora;
    private String plano;

    protected Cadastro() {}

    protected Cadastro(Long corretorId) {
        this.corretorId = corretorId;
    }

    /** Sem data de contato informada, vale a data do plano (cliente) ou hoje (potencial). */
    protected void acompanhar(Situacao situacao, LocalDate dataPlano, LocalDate ultimoContato, String nascimento) {
        if (situacao == Situacao.CLIENTE && dataPlano == null)
            throw new RegraException("dataPlano", "Informe a data de geração do plano.");
        exigirAteHoje("dataPlano", dataPlano);
        this.situacao = situacao;
        this.dataPlano = situacao == Situacao.CLIENTE ? dataPlano : null;
        registrarContato(ultimoContato != null ? ultimoContato
                : this.dataPlano != null ? this.dataPlano : Calendario.hoje());
        String novo = Textos.opcional(nascimento);
        if (!Objects.equals(diaMes(this.nascimento), diaMes(novo))) parabensAno = null; // dia corrigido volta para a agenda; só incluir o ano, não
        this.nascimento = novo;
    }

    protected void definirPlano(String operadora, String plano) {
        this.operadora = Textos.opcional(operadora);
        this.plano = Textos.opcional(plano);
    }

    public void registrarContato(LocalDate dia) {
        exigirAteHoje("ultimoContato", dia);
        ultimoContato = dia;
    }

    public void darParabens() { parabensAno = Calendario.hoje().getYear(); }

    public void desfazerParabens() { parabensAno = null; }

    public LocalDate proximoContato(int meses) { return ultimoContato.plusMonths(meses); }

    private static void exigirAteHoje(String campo, LocalDate dia) {
        if (dia == null) return;
        if (dia.isAfter(Calendario.hoje())) throw new RegraException(campo, "A data não pode ser futura.");
        if (dia.getYear() < 1950) throw new RegraException(campo, "Confira o ano informado.");
    }

    private static String diaMes(String nascimento) { return nascimento == null ? null : nascimento.substring(0, 5); }

    public Long getId() { return id; }
    public Long getCorretorId() { return corretorId; }
    public Situacao getSituacao() { return situacao; }
    public LocalDate getDataPlano() { return dataPlano; }
    public LocalDate getUltimoContato() { return ultimoContato; }
    public String getNascimento() { return nascimento; }
    public Integer getParabensAno() { return parabensAno; }
    public String getOperadora() { return operadora; }
    public String getPlano() { return plano; }
}
