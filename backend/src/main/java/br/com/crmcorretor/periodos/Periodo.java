package br.com.crmcorretor.periodos;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
class Periodo {
    @Id
    Long corretorId;
    int mesesPessoas;
    int mesesEmpresas;

    protected Periodo() {}
}
