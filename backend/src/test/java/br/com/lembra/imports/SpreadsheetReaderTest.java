package br.com.lembra.imports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.lembra.common.RuleException;
import br.com.lembra.common.Status;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class SpreadsheetReaderTest {
    private final SpreadsheetReader reader = new SpreadsheetReader();

    @Test
    void brazilianExcelCsvWithColumnsInAnyOrder() {
        var r = reader.read("Meus clientes;;;\nCelular;NOME;Nascimento;Plano;Convênio;Bairro\n(21) 90000-0001;João Conceição;5/3/1980;Ouro;Porto Saúde;Centro\n;;;;;\n".getBytes(Charset.forName("windows-1252")));
        assertThat(r.rows()).hasSize(1);
        assertThat(r.ignoredColumns()).containsExactly("Bairro");
        ImportRow row = r.rows().getFirst();
        assertThat(row.name()).isEqualTo("João Conceição");
        assertThat(row.phone()).isEqualTo("(21) 90000-0001");
        assertThat(row.insurer()).isEqualTo("Porto Saúde");
        assertThat(row.plan()).isEqualTo("Ouro");
        assertThat(row.birthDate()).isEqualTo("05/03/1980");
        assertThat(row.status()).isEqualTo(Status.LEAD); // no plan date
    }

    @Test
    void birthYearInSpreadsheet() {
        int year = LocalDate.now().getYear();
        var rows = reader.read(("Nome;Aniversário\nA;5/3/80\nB;05/03\nC;05/03/" + year + "\nD;5/3/05\nE;1975-03-05\nF;março\n").getBytes(StandardCharsets.UTF_8)).rows();
        assertThat(rows).extracting(ImportRow::birthDate).containsExactly("05/03/1980", "05/03", "05/03", "05/03/2005", "05/03/1975", "março");
    }

    @Test
    void csvWithCommasAndQuotes() {
        var row = reader.read("Empresa,CNPJ,Nome,Telefone,Vigência\n\"Silva, Souza e Cia\",11.222.333/0001-81,Rui,2130000000,2024-02-10\n"
                .getBytes(StandardCharsets.UTF_8)).rows().getFirst();
        assertThat(row.type()).isEqualTo(ImportRow.Type.COMPANY);
        assertThat(row.name()).isEqualTo("Silva, Souza e Cia");
        assertThat(row.contactPerson()).isEqualTo("Rui");
        assertThat(row.contactPhone()).isEqualTo("2130000000");
        assertThat(row.planDate()).isEqualTo("10/02/2024");
        assertThat(row.status()).isEqualTo(Status.CLIENT);
    }

    @Test
    void excelWithRealNumbersAndDates() throws Exception {
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(reader.template())); var output = new ByteArrayOutputStream()) {
            var date = workbook.createCellStyle();
            date.setDataFormat((short) 14);
            var person = workbook.getSheet("Pessoas").createRow(1);
            person.createCell(0).setCellValue("Ana");
            person.createCell(1).setCellValue(21900000001d);
            var plan = person.createCell(7);
            plan.setCellValue(LocalDate.of(2025, 1, 9));
            plan.setCellStyle(date);
            var company = workbook.getSheet("Empresas").createRow(1);
            company.createCell(0).setCellValue("Loja");
            company.createCell(1).setCellValue(191d * 1_000_000); // a number that is too short stays invalid
            var other = workbook.getSheet("Empresas").createRow(2);
            other.createCell(0).setCellValue("Zero à esquerda");
            other.createCell(1).setCellValue(1222333000181d);
            workbook.write(output);
            var rows = reader.read(output.toByteArray()).rows();
            assertThat(rows).hasSize(3);
            assertThat(rows.get(0).phone()).isEqualTo("21900000001");
            assertThat(rows.get(0).planDate()).isEqualTo("09/01/2025");
            assertThat(rows.get(2).cnpj()).isEqualTo("01222333000181");
        }
    }

    @Test
    void badFilesGetAClearMessage() {
        assertThatThrownBy(() -> reader.read("abc\n1".getBytes())).isInstanceOf(RuleException.class).hasMessageContaining("títulos");
        assertThatThrownBy(() -> reader.read(new byte[] {'P', 'K', 3, 4, 0, 0})).isInstanceOf(RuleException.class).hasMessageContaining("abrir");
        assertThatThrownBy(() -> reader.read(reader.template())).isInstanceOf(RuleException.class).hasMessageContaining("nenhum cadastro");
    }

    /** A few KB that become hundreds of MB would take the server down by running out of memory. */
    @Test
    void zipBombIsRejectedBeforeOpening() throws Exception {
        var output = new ByteArrayOutputStream();
        try (var original = new java.util.zip.ZipInputStream(new ByteArrayInputStream(reader.template())); var zip = new java.util.zip.ZipOutputStream(output)) {
            for (var entry = original.getNextEntry(); entry != null; entry = original.getNextEntry()) {
                zip.putNextEntry(new java.util.zip.ZipEntry(entry.getName()));
                original.transferTo(zip);
            }
            zip.putNextEntry(new java.util.zip.ZipEntry("xl/media/filler.xml"));
            byte[] chunk = new byte[1_000_000];
            new java.util.Random(1).nextBytes(chunk); // varied enough to get past POI's own protection
            java.util.Arrays.fill(chunk, 20_000, chunk.length, (byte) 'a');
            for (int i = 0; i < 60; i++) zip.write(chunk);
        }
        assertThatThrownBy(() -> reader.read(output.toByteArray())).isInstanceOf(RuleException.class).hasMessageContaining("grande demais");
    }

    @Test
    void hugeCellTextIsNotMultipliedInMemory() {
        var row = reader.read(("Nome;Telefone\n" + "a".repeat(100_000) + ";21900000001\n").getBytes()).rows().getFirst();
        assertThat(row.name()).hasSizeBetween(121, 1000); // still above the limit, so the review reports the error
    }

    @Test
    void readingStopsAtTheRowLimit() {
        var text = new StringBuilder("Nome;Telefone\n");
        for (int i = 0; i < 2001; i++) text.append("Ana;21900000001\n");
        assertThatThrownBy(() -> reader.read(text.toString().getBytes())).isInstanceOf(RuleException.class).hasMessageContaining("2000");
    }

    @Test
    void secondPhoneColumnIsReportedAsIgnored() {
        var r = reader.read("Nome;Telefone;Celular\nAna;2130000000;21900000001\n".getBytes());
        assertThat(r.rows().getFirst().phone()).isEqualTo("2130000000");
        assertThat(r.ignoredColumns()).containsExactly("Celular");
        var onlyOneFilled = reader.read("Nome;Telefone;Celular\nAna;;21900000001\n".getBytes());
        assertThat(onlyOneFilled.rows().getFirst().phone()).isEqualTo("21900000001");
        assertThat(onlyOneFilled.ignoredColumns()).isEmpty();
    }
}
