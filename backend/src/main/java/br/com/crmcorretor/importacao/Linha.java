package br.com.crmcorretor.importacao;

import br.com.crmcorretor.comum.Calendario;
import br.com.crmcorretor.comum.RegraException;
import br.com.crmcorretor.comum.Situacao;
import br.com.crmcorretor.comum.Textos;
import br.com.crmcorretor.empresas.EmpresaDados;
import br.com.crmcorretor.pessoas.PessoaDados;
import java.text.Normalizer;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Um cadastro ainda em conferência. Tudo é texto, como veio do papel ou da planilha; datas em dd/mm/aaaa.
 * "nome" é o da pessoa ou o nome fantasia da empresa.
 */
record Linha(Tipo tipo, String nome, String telefone, String telefone2, String cnpj, String telefoneDecisor, String telefoneRh,
             String telefoneContato, String responsavel, String nascimento, Situacao situacao, String dataPlano, String ultimoContato,
             String operadora, String plano) {
    enum Tipo { PESSOA, EMPRESA }

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/uuuu").withResolverStyle(ResolverStyle.STRICT);
    private static final Pattern DIA_MES_ANO = Pattern.compile("(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{4}|\\d{2}))?");
    private static final Pattern ISO = Pattern.compile("(\\d{4})-(\\d{2})-(\\d{2}).*");

    /** Monta a linha a partir de campos soltos (planilha ou foto), deduzindo o que não estiver escrito. */
    static Linha de(Map<String, String> c) {
        String fantasia = valor(c, "nomeFantasia"), cnpj = valor(c, "cnpj");
        boolean empresa = !fantasia.isEmpty() || !cnpj.isEmpty();
        String telefone = valor(c, "telefone"), contato = valor(c, "telefoneContato");
        String dataPlano = data(valor(c, "dataPlano"));
        String nome = valor(c, "nome"), responsavel = valor(c, "responsavel");
        if (empresa && !fantasia.isEmpty() && responsavel.isEmpty()) responsavel = nome; // "Nome" ao lado de "Empresa" é o responsável
        String situacao = semAcento(valor(c, "situacao"));
        return new Linha(empresa ? Tipo.EMPRESA : Tipo.PESSOA,
                fantasia.isEmpty() ? nome : fantasia,
                empresa ? "" : primeiro(telefone, contato), empresa ? "" : valor(c, "telefone2"),
                cnpj.matches("\\d{12,13}") ? "0".repeat(14 - cnpj.length()) + cnpj : cnpj, // o Excel come zeros à esquerda
                empresa ? valor(c, "telefoneDecisor") : "", empresa ? valor(c, "telefoneRh") : "",
                empresa ? primeiro(contato, telefone, valor(c, "telefone2")) : "",
                empresa ? responsavel : "", nascimento(valor(c, "nascimento")),
                situacao.contains("potencial") || (dataPlano.isEmpty() && !situacao.contains("client")) ? Situacao.POTENCIAL : Situacao.CLIENTE,
                dataPlano, data(valor(c, "ultimoContato")), valor(c, "operadora"), valor(c, "plano"));
    }

    PessoaDados paraPessoa() {
        return new PessoaDados(nome, telefone, telefone2, nascimento, situacao, lerData("dataPlano", dataPlano),
                lerData("ultimoContato", ultimoContato), operadora, plano);
    }

    EmpresaDados paraEmpresa() {
        return new EmpresaDados(nome, cnpj, telefoneDecisor, telefoneRh, telefoneContato, responsavel, nascimento, situacao,
                lerData("dataPlano", dataPlano), lerData("ultimoContato", ultimoContato), operadora, plano);
    }

    static String semAcento(String texto) {
        return Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase();
    }

    private static LocalDate lerData(String campo, String texto) {
        if (Textos.opcional(texto) == null) return null;
        try {
            return LocalDate.parse(texto.trim(), DATA);
        } catch (DateTimeException e) {
            throw new RegraException(campo, "Use uma data como 25/03/2024.");
        }
    }

    /** Padroniza para dd/mm/aaaa. O que não parecer data fica como está, para a pessoa corrigir na conferência. */
    private static String data(String texto) {
        Matcher iso = ISO.matcher(texto);
        if (iso.matches()) return iso.group(3) + "/" + iso.group(2) + "/" + iso.group(1);
        Matcher m = DIA_MES_ANO.matcher(texto);
        if (!m.matches() || m.group(3) == null) return texto;
        return doisDigitos(m.group(1)) + "/" + doisDigitos(m.group(2)) + "/" + (m.group(3).length() == 2 ? "20" : "") + m.group(3);
    }

    /**
     * Aniversário com ou sem ano. Ano com dois dígitos é lido como o de um adulto: 80 vira 1980, 05 vira 2005.
     * Ano atual ou passado é descartado: é o Excel completando sozinho uma data digitada só com dia e mês.
     */
    private static String nascimento(String texto) {
        int anoAtual = Calendario.hoje().getYear();
        Matcher curto = DIA_MES_ANO.matcher(texto);
        String t = data(texto);
        Matcher m = DIA_MES_ANO.matcher(t);
        if (!m.matches()) return t;
        String diaMes = doisDigitos(m.group(1)) + "/" + doisDigitos(m.group(2));
        if (m.group(3) == null) return diaMes;
        int ano = Integer.parseInt(m.group(3));
        if (curto.matches() && curto.group(3).length() == 2 && ano > anoAtual - 18) return diaMes + "/" + (ano - 100);
        return ano == anoAtual || ano == anoAtual - 1 ? diaMes : diaMes + "/" + ano;
    }

    private static String doisDigitos(String n) { return n.length() == 1 ? "0" + n : n; }

    private static String valor(Map<String, String> campos, String campo) {
        String v = campos.get(campo);
        return v == null ? "" : v.strip();
    }

    private static String primeiro(String... textos) {
        for (String t : textos) if (!t.isEmpty()) return t;
        return "";
    }
}
