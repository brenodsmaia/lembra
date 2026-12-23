package br.com.crmcorretor.agenda;

import br.com.crmcorretor.comum.Situacao;
import java.time.LocalDate;
import java.util.List;

/** Algo a fazer em um dia. "atrasadoDesde" só vem preenchido em contato vencido, e "idade" (a que completa), em aniversário com ano. */
record Tarefa(LocalDate data, Tipo tipo, Origem origem, Long cadastroId, String titulo, String empresa, Situacao situacao,
              LocalDate dataPlano, LocalDate ultimoContato, LocalDate atrasadoDesde, String operadora, String plano, Integer idade, List<Fone> telefones) {
    enum Tipo { ANIVERSARIO, CONTATO }

    enum Origem { PESSOA, EMPRESA }

    record Fone(String rotulo, String numero) {}
}
