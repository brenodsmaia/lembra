package br.com.crmcorretor.comum;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/** Regras de data do CRM. São funções puras: recebem "hoje" para serem fáceis de testar. */
public final class Calendario {
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    private Calendario() {}

    public static LocalDate hoje() {
        return LocalDate.now(BRASILIA);
    }

    /** Dias de contato entre "de" e "ate". Contato atrasado cai em hoje, e as repetições partem daí. */
    public static List<LocalDate> contatosEntre(LocalDate proximo, int meses, LocalDate hoje, LocalDate de, LocalDate ate) {
        LocalDate inicio = proximo.isBefore(hoje) ? hoje : proximo;
        List<LocalDate> dias = new ArrayList<>();
        LocalDate dia = inicio;
        for (int i = 1; !dia.isAfter(ate); i++) {
            if (!dia.isBefore(de)) dias.add(dia);
            dia = inicio.plusMonths((long) i * meses); // sempre a partir do início: 31/01, 28/02, 31/03
        }
        return dias;
    }

    /** Está atrasado quem teve o último contato antes deste dia. Mesma conta de "último contato + meses < hoje". */
    public static LocalDate limiteDeAtraso(int meses, LocalDate hoje) {
        LocalDate limite = hoje.minusMonths(meses);
        return limite.plusMonths(meses).isBefore(hoje) ? limite.plusDays(1) : limite; // 31/03 menos 1 mês é 28/02, que venceu em 28/03
    }

    /** Aniversários de hoje em diante, sem os anos em que os parabéns já foram dados. */
    public static List<LocalDate> aniversariosEntre(String nascimento, Integer parabensAno, LocalDate hoje, LocalDate de, LocalDate ate) {
        List<LocalDate> dias = new ArrayList<>();
        if (nascimento == null) return dias;
        MonthDay data = lerDiaMes(nascimento);
        for (int ano = de.getYear(); ano <= ate.getYear(); ano++) {
            LocalDate dia = data.atYear(ano); // 29/02 vira 28/02 em ano não bissexto
            boolean feito = parabensAno != null && parabensAno == ano;
            if (!feito && !dia.isBefore(hoje) && !dia.isBefore(de) && !dia.isAfter(ate)) dias.add(dia);
        }
        return dias;
    }

    /** Dia e mês de "dd/mm" ou "dd/mm/aaaa". Lança DateTimeException se a data não existir. */
    public static MonthDay lerDiaMes(String texto) {
        if (!texto.matches("\\d{2}/\\d{2}(/\\d{4})?")) throw new DateTimeException("Formato esperado: dd/mm ou dd/mm/aaaa");
        MonthDay data = MonthDay.of(Integer.parseInt(texto.substring(3, 5)), Integer.parseInt(texto.substring(0, 2)));
        Integer ano = anoDe(texto);
        if (ano != null) {
            if (!data.isValidYear(ano)) throw new DateTimeException("29/02 só existe em ano bissexto");
            if (ano < 1900 || data.atYear(ano).isAfter(hoje())) throw new DateTimeException("Ano de nascimento inválido");
        }
        return data;
    }

    /** Ano de nascimento, ou null quando só há dia e mês. */
    public static Integer anoDe(String nascimento) {
        return nascimento != null && nascimento.length() == 10 ? Integer.valueOf(nascimento.substring(6)) : null;
    }
}
