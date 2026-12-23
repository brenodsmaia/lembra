package br.com.crmcorretor.comum;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class CalendarioTest {
    private static final LocalDate HOJE = d("2026-12-23");

    private static LocalDate d(String texto) { return LocalDate.parse(texto); }

    @Test
    void contatoAtrasadoCaiHojeESeRepeteAPartirDeHoje() {
        assertThat(Calendario.contatosEntre(d("2026-11-23"), 2, HOJE, d("2026-12-01"), d("2027-02-28")))
                .containsExactly(HOJE, d("2027-02-23"));
    }

    @Test
    void contatoFuturoNaoApareceAntesDaData() {
        assertThat(Calendario.contatosEntre(d("2027-01-04"), 3, HOJE, d("2026-12-01"), d("2026-12-31"))).isEmpty();
    }

    @Test
    void repeticaoNoFimDoMesNaoPerdeODia31() {
        assertThat(Calendario.contatosEntre(d("2027-01-31"), 1, HOJE, d("2027-01-01"), d("2027-03-31")))
                .containsExactly(d("2027-01-31"), d("2027-02-28"), d("2027-03-31"));
    }

    @Test
    void aniversarioDe29DeFevereiroCaiNoDia28EmAnoComum() {
        assertThat(Calendario.aniversariosEntre("29/02", null, HOJE, d("2027-02-01"), d("2028-03-01")))
                .isEqualTo(List.of(d("2027-02-28"), d("2028-02-29")));
    }

    @Test
    void parabensDadosSomemSoNaqueleAno() {
        assertThat(Calendario.aniversariosEntre("23/12", 2026, HOJE, d("2026-12-01"), d("2027-12-31")))
                .containsExactly(d("2027-12-23"));
    }

    @Test
    void cnpjNumericoEAlfanumerico() {
        assertThat(Validadores.cnpjValido("12ABC34501DE35")).isTrue(); // exemplo oficial da Receita
        assertThat(Validadores.cnpjValido("11222333000181")).isTrue();
        assertThat(Validadores.cnpjValido("11222333000182")).isFalse();
        assertThat(Validadores.cnpjValido("00000000000000")).isFalse();
    }

    @Test
    void limiteDeAtrasoDaOMesmoResultadoQueSomarOsMeses() {
        for (int meses : new int[] {1, 2, 3, 12, 60})
            for (LocalDate hoje = d("2027-01-01"); hoje.isBefore(d("2028-04-02")); hoje = hoje.plusDays(1)) {
                LocalDate limite = Calendario.limiteDeAtraso(meses, hoje);
                for (LocalDate contato = limite.minusDays(5); contato.isBefore(limite.plusDays(5)); contato = contato.plusDays(1))
                    assertThat(contato.isBefore(limite)).as("%s + %s meses, em %s", contato, meses, hoje).isEqualTo(contato.plusMonths(meses).isBefore(hoje));
            }
    }

    @Test
    void anoDoAniversarioEOpcionalMasPrecisaExistir() {
        assertThat(Calendario.anoDe("05/03/1980")).isEqualTo(1980);
        assertThat(Calendario.anoDe("05/03")).isNull();
        assertThat(Calendario.lerDiaMes("29/02/2000")).isEqualTo(Calendario.lerDiaMes("29/02"));
        for (String ruim : new String[] {"29/02/2001", "05/03/1899", "05/03/2999", "05/03/80", "31/04/1980"})
            org.assertj.core.api.Assertions.assertThatThrownBy(() -> Calendario.lerDiaMes(ruim)).as(ruim).isInstanceOf(java.time.DateTimeException.class);
    }
}
