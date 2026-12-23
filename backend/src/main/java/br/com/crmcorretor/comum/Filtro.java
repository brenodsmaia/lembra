package br.com.crmcorretor.comum;

import java.time.LocalDate;
import java.util.List;

/** Filtros das listas de pessoas e empresas. */
public enum Filtro {
    TODOS, ATRASADOS, CLIENTES, POTENCIAIS;

    public List<Situacao> situacoes() {
        return switch (this) {
            case CLIENTES -> List.of(Situacao.CLIENTE);
            case POTENCIAIS -> List.of(Situacao.POTENCIAL);
            default -> List.of(Situacao.values());
        };
    }

    /** Só entram na lista cadastros com último contato antes deste dia. */
    public LocalDate contatoAntesDe(int meses) {
        return this == ATRASADOS ? Calendario.limiteDeAtraso(meses, Calendario.hoje()) : LocalDate.of(9999, 12, 31);
    }
}
