package br.com.lembra.imports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.lembra.common.RuleException;
import br.com.lembra.contacts.Status;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.poifs.crypt.Decryptor;
import org.apache.poi.poifs.crypt.EncryptionInfo;
import org.apache.poi.poifs.crypt.EncryptionMode;
import org.apache.poi.poifs.filesystem.POIFSFileSystem;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;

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

    /** Each separator is an empty cell, so a file of this kind takes much more memory than its size. */
    @Test
    void largeCsvIsRejected() {
        assertThatThrownBy(() -> reader.read(("Nome;Telefone\n" + ";".repeat(2_000_000)).getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(RuleException.class).hasMessageContaining("grande demais");
    }

    @Test
    void decimalNumbersKeepTheirDigits() throws Exception {
        for (Workbook workbook : List.of(new XSSFWorkbook(), new HSSFWorkbook())) {
            try (workbook; var output = new ByteArrayOutputStream()) {
                var sheet = workbook.createSheet();
                var headers = sheet.createRow(0);
                var person = sheet.createRow(1);
                headers.createCell(0).setCellValue("Nome");
                headers.createCell(1).setCellValue("Telefone");
                headers.createCell(2).setCellValue("Plano");
                person.createCell(0).setCellValue("Ana");
                person.createCell(1).setCellValue(21900000001d);
                person.createCell(2).setCellValue(1234.56);
                workbook.write(output);
                var row = reader.read(output.toByteArray()).rows().getFirst();
                assertThat(row.phone()).isEqualTo("21900000001");
                assertThat(row.plan()).isEqualTo("1234.56");
            }
        }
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

    /** The template with one of its files replaced, repeating a piece of XML. */
    private byte[] tampered(String entry, String start, String piece, int times, String end) throws Exception {
        var output = new ByteArrayOutputStream();
        try (var original = new ZipInputStream(new ByteArrayInputStream(reader.template())); var zip = new ZipOutputStream(output)) {
            for (var e = original.getNextEntry(); e != null; e = original.getNextEntry()) {
                if (e.getName().equals(entry)) continue;
                zip.putNextEntry(new ZipEntry(e.getName()));
                original.transferTo(zip);
            }
            zip.putNextEntry(new ZipEntry(entry));
            zip.write(start.getBytes());
            byte[] pieces = piece.repeat(1000).getBytes();
            for (int i = 0; i < times / 1000; i++) zip.write(pieces);
            zip.write(end.getBytes());
        }
        return output.toByteArray();
    }

    /** A few KB that become hundreds of MB would take the server down by running out of memory. */
    @Test
    void zipBombIsRejected() throws Exception {
        byte[] file = tampered("xl/media/filler.xml", "", "aaaaaaaaaa", 6_000_000, "");
        assertThatThrownBy(() -> reader.read(file)).isInstanceOf(RuleException.class).hasMessageContaining("grande demais");
    }

    /** Files under the size limit, but with millions of tiny pieces. Only the text of the cells may take memory, never the pieces. */
    @Test
    void millionsOfTinyPiecesTakeLittleMemory() throws Exception {
        String sheet = "xl/worksheets/sheet1.xml", ns = " xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"";
        String headers = "<worksheet" + ns + "><sheetData><row><c t=\"inlineStr\"><is><t>Nome</t></is></c><c t=\"inlineStr\"><is><t>Telefone</t></is></c></row>";
        var files = List.of(
                tampered(sheet, headers + "<row>", "<c/>", 4_500_000, "</row></sheetData></worksheet>"),
                tampered(sheet, headers, "<row/>", 3_000_000, "</sheetData></worksheet>"),
                tampered("xl/styles.xml", "<styleSheet" + ns + "><cellXfs>", "<xf/>", 3_500_000, "</cellXfs></styleSheet>"),
                tampered("docProps/core.xml", "<a>", "<a/>", 4_500_000, "</a>"),
                tampered("xl/sharedStrings.xml", "<sst" + ns + ">", "<si/>", 3_500_000, "</sst>"),
                tampered(sheet, "", "<a>", 6_000_000, ""));
        for (byte[] file : files) {
            assertThat(file.length).isLessThan(200_000);
            var threads = (com.sun.management.ThreadMXBean) java.lang.management.ManagementFactory.getThreadMXBean();
            long before = threads.getCurrentThreadAllocatedBytes();
            assertThatThrownBy(() -> reader.read(file)).isInstanceOf(RuleException.class);
            assertThat(threads.getCurrentThreadAllocatedBytes() - before).isLessThan(300_000_000); // everything ever allocated; most is freed on the way
        }
    }

    @Test
    void waitingForAnotherSpreadsheetHasALimit() throws Exception {
        var started = new CountDownLatch(1);
        var finish = new CountDownLatch(1);
        try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
            threads.submit(() -> reader.read(() -> {
                started.countDown();
                try { finish.await(); } catch (InterruptedException e) { throw new java.io.IOException(e); }
                return new ByteArrayInputStream(new byte[0]);
            }));
            started.await();
            try {
                assertThatThrownBy(() -> reader.read(new ByteArrayResource("Nome;Telefone\nAna;21900000001\n".getBytes())))
                        .isInstanceOf(RuleException.class).hasMessageContaining("Há outras planilhas");
            } finally {
                finish.countDown();
            }
        }
        assertThat(reader.read(new ByteArrayResource("Nome;Telefone\nAna;21900000001\n".getBytes())).rows()).hasSize(1);
    }

    /** The same workbook in both formats must give the same result. */
    @Test
    void oldAndNewExcelFormatsReadTheSame() throws Exception {
        for (Workbook workbook : List.of(new XSSFWorkbook(), new HSSFWorkbook())) {
            try (workbook; var output = new ByteArrayOutputStream()) {
                var date = workbook.createCellStyle();
                date.setDataFormat(workbook.createDataFormat().getFormat("dd\\/mm\\/yyyy;@"));
                var bold = workbook.createFont();
                bold.setBold(true);
                var sheet = workbook.createSheet("Clientes");
                sheet.createRow(0).createCell(0).setCellValue("Minha carteira");
                String[] headers = {"Telefone", "Vigência", "Nome", "Plano", "Operadora"};
                var titles = sheet.createRow(2);
                for (int i = 0; i < headers.length; i++) titles.createCell(i + 1).setCellValue(headers[i]);
                var row = sheet.createRow(5);
                row.createCell(1).setCellValue(2.1900000001e10);
                var plan = row.createCell(2);
                plan.setCellValue(LocalDate.of(2025, 1, 9));
                plan.setCellStyle(date);
                var name = workbook.getCreationHelper().createRichTextString("João & Filhos");
                name.applyFont(0, 4, bold);
                row.createCell(3).setCellValue(name);
                row.createCell(4).setCellFormula("CONCATENATE(\"Ou\",\"ro\")");
                row.createCell(5).setCellFormula("1+1");
                workbook.getCreationHelper().createFormulaEvaluator().evaluateAll();
                var other = workbook.createSheet("Empresas");
                var otherTitles = other.createRow(0);
                otherTitles.createCell(0).setCellValue("Empresa");
                otherTitles.createCell(1).setCellValue("CNPJ");
                var company = other.createRow(1);
                company.createCell(0).setCellValue("Loja");
                company.createCell(1).setCellValue("11.222.333/0001-81");
                workbook.write(output);

                var rows = reader.read(output.toByteArray()).rows();
                assertThat(rows).hasSize(2);
                assertThat(rows.get(0).name()).isEqualTo("João & Filhos");
                assertThat(rows.get(0).phone()).isEqualTo("21900000001");
                assertThat(rows.get(0).planDate()).isEqualTo("09/01/2025");
                assertThat(rows.get(0).plan()).isEqualTo("Ouro");
                assertThat(rows.get(0).insurer()).isEqualTo("2");
                assertThat(rows.get(1).cnpj()).isEqualTo("11.222.333/0001-81");
            }
        }
    }

    @Test
    void largeOldExcelFileIsRejected() {
        byte[] file = new byte[2_000_001];
        file[0] = (byte) 0xD0;
        file[1] = (byte) 0xCF;
        assertThatThrownBy(() -> reader.read(file)).isInstanceOf(RuleException.class).hasMessageContaining("salve como .xlsx");
    }

    /** An .xlsx with Excel's default password looks like an .xls. Opening it would skip the size limits. */
    @Test
    void encryptedExcelIsRejected() throws Exception {
        var info = new EncryptionInfo(EncryptionMode.agile);
        info.getEncryptor().confirmPassword(Decryptor.DEFAULT_PASSWORD);
        try (var container = new POIFSFileSystem(); var output = new ByteArrayOutputStream()) {
            try (var encrypted = info.getEncryptor().getDataStream(container)) {
                encrypted.write(reader.template());
            }
            container.writeFilesystem(output);
            assertThatThrownBy(() -> reader.read(output.toByteArray())).isInstanceOf(RuleException.class).hasMessageContaining("senha");
        }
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
