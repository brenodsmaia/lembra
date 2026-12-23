package br.com.crmcorretor.importacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.crmcorretor.comum.RegraException;
import br.com.crmcorretor.comum.Situacao;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class LeitorDePlanilhaTest {
    private final LeitorDePlanilha leitor = new LeitorDePlanilha();

    @Test
    void csvDoExcelBrasileiroComColunasForaDeOrdem() {
        var r = leitor.ler("Meus clientes;;;\nCelular;NOME;Nascimento;Plano;Convênio;Bairro\n(21) 90000-0001;João Conceição;5/3/1980;Ouro;Porto Saúde;Centro\n;;;;;\n".getBytes(Charset.forName("windows-1252")));
        assertThat(r.linhas()).hasSize(1);
        assertThat(r.colunasIgnoradas()).containsExactly("Bairro");
        Linha l = r.linhas().getFirst();
        assertThat(l.nome()).isEqualTo("João Conceição");
        assertThat(l.telefone()).isEqualTo("(21) 90000-0001");
        assertThat(l.operadora()).isEqualTo("Porto Saúde");
        assertThat(l.plano()).isEqualTo("Ouro");
        assertThat(l.nascimento()).isEqualTo("05/03/1980");
        assertThat(l.situacao()).isEqualTo(Situacao.POTENCIAL); // sem data de plano
    }

    @Test
    void anoDoAniversarioNaPlanilha() {
        int ano = LocalDate.now().getYear();
        var linhas = leitor.ler(("Nome;Aniversário\nA;5/3/80\nB;05/03\nC;05/03/" + ano + "\nD;5/3/05\nE;1975-03-05\nF;março\n").getBytes(StandardCharsets.UTF_8)).linhas();
        assertThat(linhas).extracting(Linha::nascimento).containsExactly("05/03/1980", "05/03", "05/03", "05/03/2005", "05/03/1975", "março");
    }

    @Test
    void csvComVirgulaEAspas() {
        var l = leitor.ler("Empresa,CNPJ,Nome,Telefone,Vigência\n\"Silva, Souza e Cia\",11.222.333/0001-81,Rui,2130000000,2024-02-10\n"
                .getBytes(StandardCharsets.UTF_8)).linhas().getFirst();
        assertThat(l.tipo()).isEqualTo(Linha.Tipo.EMPRESA);
        assertThat(l.nome()).isEqualTo("Silva, Souza e Cia");
        assertThat(l.responsavel()).isEqualTo("Rui");
        assertThat(l.telefoneContato()).isEqualTo("2130000000");
        assertThat(l.dataPlano()).isEqualTo("10/02/2024");
        assertThat(l.situacao()).isEqualTo(Situacao.CLIENTE);
    }

    @Test
    void excelComNumerosEDatasDeVerdade() throws Exception {
        try (var pasta = new XSSFWorkbook(new ByteArrayInputStream(leitor.modelo())); var saida = new ByteArrayOutputStream()) {
            var data = pasta.createCellStyle();
            data.setDataFormat((short) 14);
            var pessoa = pasta.getSheet("Pessoas").createRow(1);
            pessoa.createCell(0).setCellValue("Ana");
            pessoa.createCell(1).setCellValue(21900000001d);
            var plano = pessoa.createCell(7);
            plano.setCellValue(LocalDate.of(2025, 1, 9));
            plano.setCellStyle(data);
            var empresa = pasta.getSheet("Empresas").createRow(1);
            empresa.createCell(0).setCellValue("Loja");
            empresa.createCell(1).setCellValue(191d * 1_000_000); // número curto demais continua inválido
            var outra = pasta.getSheet("Empresas").createRow(2);
            outra.createCell(0).setCellValue("Zero à esquerda");
            outra.createCell(1).setCellValue(1222333000181d);
            pasta.write(saida);
            var linhas = leitor.ler(saida.toByteArray()).linhas();
            assertThat(linhas).hasSize(3);
            assertThat(linhas.get(0).telefone()).isEqualTo("21900000001");
            assertThat(linhas.get(0).dataPlano()).isEqualTo("09/01/2025");
            assertThat(linhas.get(2).cnpj()).isEqualTo("01222333000181");
        }
    }

    @Test
    void arquivosRuinsTemMensagemClara() {
        assertThatThrownBy(() -> leitor.ler("abc\n1".getBytes())).isInstanceOf(RegraException.class).hasMessageContaining("títulos");
        assertThatThrownBy(() -> leitor.ler(new byte[] {'P', 'K', 3, 4, 0, 0})).isInstanceOf(RegraException.class).hasMessageContaining("abrir");
        assertThatThrownBy(() -> leitor.ler(leitor.modelo())).isInstanceOf(RegraException.class).hasMessageContaining("nenhum cadastro");
    }

    /** Poucos KB que viram centenas de MB: derrubaria o servidor por falta de memória. */
    @Test
    void planilhaCompactadaDemaisERecusadaSemAbrir() throws Exception {
        var saida = new ByteArrayOutputStream();
        try (var original = new java.util.zip.ZipInputStream(new ByteArrayInputStream(leitor.modelo())); var zip = new java.util.zip.ZipOutputStream(saida)) {
            for (var parte = original.getNextEntry(); parte != null; parte = original.getNextEntry()) {
                zip.putNextEntry(new java.util.zip.ZipEntry(parte.getName()));
                original.transferTo(zip);
            }
            zip.putNextEntry(new java.util.zip.ZipEntry("xl/media/enchimento.xml"));
            byte[] bloco = new byte[1_000_000];
            new java.util.Random(1).nextBytes(bloco); // variado o bastante para passar na proteção do POI
            java.util.Arrays.fill(bloco, 20_000, bloco.length, (byte) 'a');
            for (int i = 0; i < 60; i++) zip.write(bloco);
        }
        assertThatThrownBy(() -> leitor.ler(saida.toByteArray())).isInstanceOf(RegraException.class).hasMessageContaining("grande demais");
    }

    @Test
    void textoGiganteNaCelulaNaoEMultiplicadoNaMemoria() {
        var l = leitor.ler(("Nome;Telefone\n" + "a".repeat(100_000) + ";21900000001\n").getBytes()).linhas().getFirst();
        assertThat(l.nome()).hasSizeBetween(121, 1000); // continua acima do limite, para a conferência apontar o erro
    }

    @Test
    void linhasDemaisParamALeituraNoLimite() {
        var texto = new StringBuilder("Nome;Telefone\n");
        for (int i = 0; i < 2001; i++) texto.append("Ana;21900000001\n");
        assertThatThrownBy(() -> leitor.ler(texto.toString().getBytes())).isInstanceOf(RegraException.class).hasMessageContaining("2000");
    }

    @Test
    void segundaColunaDeTelefoneNaoSomeSemAviso() {
        var r = leitor.ler("Nome;Telefone;Celular\nAna;2130000000;21900000001\n".getBytes());
        assertThat(r.linhas().getFirst().telefone()).isEqualTo("2130000000");
        assertThat(r.colunasIgnoradas()).containsExactly("Celular");
        var soUmPreenchido = leitor.ler("Nome;Telefone;Celular\nAna;;21900000001\n".getBytes());
        assertThat(soUmPreenchido.linhas().getFirst().telefone()).isEqualTo("21900000001");
        assertThat(soUmPreenchido.colunasIgnoradas()).isEmpty();
    }
}
