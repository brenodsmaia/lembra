package br.com.lembra.imports;

import br.com.lembra.common.RuleException;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.StringReader;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.locks.Lock;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.StreamSupport;
import org.apache.commons.compress.archivers.zip.ZipArchiveInputStream;
import org.apache.commons.csv.CSVFormat;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

/** Reads .xlsx, .xls and .csv. Columns can be in any order: they are recognized by their header. */
@Component
class SpreadsheetReader {
    record ParsedFile(List<ImportRow> rows, Set<String> ignoredColumns) {}

    static final int MAX_ROWS = 2000;
    private static final int MAX_UNZIPPED_BYTES = 20_000_000; // bytes; 2000 contacts take about 1 million
    private static final int MAX_CELL_LENGTH = 500; // above every field limit, so the review still reports the error

    private static final Lock ONE_AT_A_TIME = new ReentrantLock(true); // at the limit, an Excel file takes hundreds of MB for about 1 second

    /** Headers accepted for each field, without accents, spaces or punctuation. They match what brokers write, so they are in Portuguese. */
    private static final Map<String, String> HEADERS = new HashMap<>();
    static {
        headers("name", "nome", "nomecompleto", "cliente", "nomedocliente", "pessoa");
        headers("tradeName", "nomefantasia", "fantasia", "empresa", "nomedaempresa", "razaosocial");
        headers("phone", "telefone", "telefone1", "tel", "fone", "celular", "whatsapp", "zap", "telefonecelular");
        headers("phone2", "telefone2", "tel2", "celular2", "fixo", "telefonefixo", "outrotelefone");
        headers("cnpj", "cnpj");
        headers("decisionMakerPhone", "telefonedodecisor", "telefonedecisor", "decisor");
        headers("hrPhone", "telefonedorh", "telefonerh", "rh");
        headers("contactPhone", "telefonedocontato", "telefonecontato", "contato");
        headers("contactPerson", "responsavel", "nomedoresponsavel");
        headers("birthDate", "aniversario", "datadeaniversario", "aniversariodoresponsavel", "nascimentodoresponsavel", "datadenascimentodoresponsavel", "nascimento", "datadenascimento", "dtnascimento", "datanascimento");
        headers("insurer", "operadora", "operadoradesaude", "seguradora", "convenio");
        headers("plan", "plano", "nomedoplano", "planodesaude", "tipodeplano", "tipodoplano");
        headers("status", "situacao", "status");
        headers("planDate", "datadegeracaodoplano", "datadoplano", "dataplano", "iniciodoplano", "vigencia", "iniciodavigencia", "iniciovigencia");
        headers("lastContact", "ultimocontato", "datadoultimocontato", "dataultimocontato");
    }

    private static void headers(String field, String... names) { for (String n : names) HEADERS.put(n, field); }

    ParsedFile read(byte[] file) {
        List<ImportRow> rows = new ArrayList<>();
        Set<String> ignored = new LinkedHashSet<>();
        boolean foundHeaders = isExcel(file) ? readExcel(file, rows, ignored) : readCsv(file, rows, ignored);
        if (!foundHeaders)
            throw new RuleException("file", "Não encontrei os títulos das colunas. A primeira linha precisa ter, por exemplo, Nome e Telefone.");
        if (rows.isEmpty()) throw new RuleException("file", "A planilha não tem nenhum cadastro preenchido.");
        return new ParsedFile(rows, ignored);
    }

    /** Reads one row at a time and stops at the limit, without loading the whole file. Returns whether headers were found. */
    private static boolean convert(Iterator<List<String>> sheet, List<ImportRow> target, Set<String> ignored) {
        for (int i = 0; i < 10 && sheet.hasNext(); i++) { // there may be a heading above the column headers
            List<String> headers = sheet.next();
            List<String> fields = headers.stream().map(t -> HEADERS.get(ImportRow.withoutAccents(t).replaceAll("[^a-z0-9]", ""))).toList();
            if ((!fields.contains("name") && !fields.contains("tradeName")) || fields.stream().filter(c -> c != null).count() < 2) continue;
            for (int c = 0; c < fields.size(); c++)
                if (fields.get(c) == null && !headers.get(c).isBlank()) ignored.add(headers.get(c).strip());
            while (sheet.hasNext()) {
                List<String> row = sheet.next();
                Map<String, String> values = new HashMap<>();
                for (int c = 0; c < Math.min(fields.size(), row.size()); c++)
                    if (fields.get(c) != null && !row.get(c).isBlank() && values.putIfAbsent(fields.get(c), row.get(c)) != null)
                        ignored.add(headers.get(c).strip()); // two columns for the same field (Telefone and Celular): report that this one was left out
                if (values.isEmpty()) continue;
                if (target.size() == MAX_ROWS) throw new RuleException("file", "Envie no máximo " + MAX_ROWS + " cadastros por vez.");
                target.add(ImportRow.from(values));
            }
            return true;
        }
        return false;
    }

    private static String clean(String text) {
        return (text.length() > MAX_CELL_LENGTH ? text.substring(0, MAX_CELL_LENGTH) : text).replace("\0", ""); // PostgreSQL does not accept \0
    }

    private static boolean isExcel(byte[] b) {
        return b.length > 4 && ((b[0] == 'P' && b[1] == 'K') || (b[0] == (byte) 0xD0 && b[1] == (byte) 0xCF));
    }

    /** An .xlsx is a zip: a few KB can become gigabytes in memory. Measures before opening, reading the zip the way POI does. */
    private static void checkSize(byte[] file) throws IOException {
        long total = 0;
        byte[] chunk = new byte[8192];
        try (var zip = new ZipArchiveInputStream(new ByteArrayInputStream(file))) {
            while (zip.getNextEntry() != null)
                for (int n = zip.read(chunk); n >= 0; n = zip.read(chunk))
                    if ((total += n) > MAX_UNZIPPED_BYTES)
                        throw new RuleException("file", "Esta planilha é grande demais. Copie só os clientes para uma planilha nova e envie de novo.");
        }
    }

    private static boolean readExcel(byte[] file, List<ImportRow> target, Set<String> ignored) {
        ONE_AT_A_TIME.lock();
        try (Workbook workbook = open(file)) {
            DataFormatter format = new DataFormatter();
            format.setUseCachedValuesForFormulaCells(true);
            boolean foundHeaders = false;
            for (Sheet sheet : workbook)
                foundHeaders |= convert(StreamSupport.stream(sheet.spliterator(), false).map(row -> cells(row, format)).iterator(), target, ignored);
            return foundHeaders;
        } catch (RuleException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw new RuleException("file", "Não consegui abrir esta planilha. Confira se ela não tem senha e salve de novo como .xlsx.");
        } finally {
            ONE_AT_A_TIME.unlock();
        }
    }

    private static Workbook open(byte[] file) throws IOException {
        if (file[0] == 'P') checkSize(file);
        return WorkbookFactory.create(new ByteArrayInputStream(file));
    }

    private static List<String> cells(Row row, DataFormatter format) {
        List<String> cells = new ArrayList<>();
        for (int c = 0; c < Math.min(row.getLastCellNum(), 60); c++) cells.add(clean(text(row.getCell(c), format)));
        return cells;
    }

    private static String text(Cell cell, DataFormatter format) {
        if (cell == null) return "";
        CellType type = cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
        if (type != CellType.NUMERIC) return format.formatCellValue(cell);
        if (DateUtil.isCellDateFormatted(cell))
            return cell.getLocalDateTimeCellValue().format(DateTimeFormatter.ofPattern("dd/MM/uuuu"));
        return new BigDecimal(cell.getNumericCellValue()).stripTrailingZeros().toPlainString(); // keeps phones from becoming 2.19E+10
    }

    private static boolean readCsv(byte[] file, List<ImportRow> target, Set<String> ignored) {
        String text = decode(file);
        String firstLine = text.lines().findFirst().orElse("");
        char delimiter = ';';
        for (char c : new char[] {',', '\t'})
            if (count(firstLine, c) > count(firstLine, delimiter)) delimiter = c;
        try (var csv = CSVFormat.DEFAULT.builder().setDelimiter(delimiter).get().parse(new StringReader(text))) {
            return convert(csv.stream().map(r -> r.stream().map(SpreadsheetReader::clean).toList()).iterator(), target, ignored);
        } catch (RuleException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw new RuleException("file", "Não consegui ler este arquivo. Envie uma planilha .xlsx, .xls ou .csv.");
        }
    }

    private static long count(String text, char c) { return text.chars().filter(x -> x == c).count(); }

    /** Brazilian Excel usually saves CSV as Windows-1252, not UTF-8. */
    private static String decode(byte[] b) {
        try {
            return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b)).toString().replace("\uFEFF", "");
        } catch (CharacterCodingException e) {
            return new String(b, Charset.forName("windows-1252"));
        }
    }

    /** Blank spreadsheet for the broker to fill in. */
    byte[] template() {
        Map<String, List<String>> sheets = Map.of(
                "Pessoas", Arrays.asList("Nome", "Telefone", "Telefone 2", "Data de nascimento", "Situação", "Operadora", "Plano",
                        "Data de geração do plano", "Último contato"),
                "Empresas", Arrays.asList("Nome fantasia", "CNPJ", "Telefone do decisor", "Telefone do RH", "Telefone do contato",
                        "Nome do responsável", "Nascimento do responsável", "Situação", "Operadora", "Plano", "Data de geração do plano", "Último contato"));
        try (Workbook workbook = new XSSFWorkbook(); var output = new ByteArrayOutputStream()) {
            var bold = workbook.createFont();
            bold.setBold(true);
            var headerStyle = workbook.createCellStyle();
            headerStyle.setFont(bold);
            var textStyle = workbook.createCellStyle(); // keeps Excel from changing phones, CNPJ and dates
            textStyle.setDataFormat(workbook.createDataFormat().getFormat("@"));
            for (String name : List.of("Pessoas", "Empresas")) {
                Sheet sheet = workbook.createSheet(name);
                Row row = sheet.createRow(0);
                List<String> columns = sheets.get(name);
                for (int c = 0; c < columns.size(); c++) {
                    Cell cell = row.createCell(c);
                    cell.setCellValue(columns.get(c));
                    cell.setCellStyle(headerStyle);
                    sheet.setDefaultColumnStyle(c, textStyle);
                    sheet.setColumnWidth(c, 26 * 256);
                }
                sheet.createFreezePane(0, 1);
            }
            workbook.write(output);
            return output.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
