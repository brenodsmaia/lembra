package br.com.lembra.imports;

import br.com.lembra.common.RuleException;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.BitSet;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import org.apache.commons.compress.archivers.zip.ZipArchiveInputStream;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.util.XMLHelper;

/**
 * Reads the text of an .xlsx (a zip of XML files) one row at a time.
 * It does not use POI to open the file: POI builds objects for the whole workbook, even in its streaming mode (styles, properties),
 * and a file of a few hundred KB with millions of tiny cells would take the server down by running out of memory.
 */
class XlsxFile {
    static final int MAX_COLUMNS = 60;
    static final int MAX_CELL_LENGTH = 500; // above every field limit, so the review still reports the error
    private static final int MAX_UNZIPPED_BYTES = 20_000_000; // 2000 contacts take about 1 million
    private static final int MAX_SHARED_STRINGS = 300_000; // 2000 contacts use at most 30 thousand
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu");
    private static final Pattern ESCAPED = Pattern.compile("_x([0-9A-Fa-f]{4})_"); // how Excel writes control characters

    private final XMLInputFactory xmlFactory = XMLHelper.newXMLInputFactory(); // refuses external entities
    private final Map<String, byte[]> parts = new HashMap<>();
    private final Set<String> sheets = new LinkedHashSet<>();
    private final List<String> sharedStrings = new ArrayList<>();
    private final BitSet dateStyles = new BitSet(); // which cell styles show the number as a date
    private boolean dates1904;

    XlsxFile(byte[] file) throws IOException, XMLStreamException {
        xmlFactory.setProperty("jdk.xml.maxElementDepth", "100"); // each open element takes memory
        unzip(file);
        String workbook = relations("").values().stream().filter(r -> r.type.equals("officeDocument")).findFirst().orElseThrow().path;
        Map<String, Relation> related = relations(workbook);
        for (Relation r : related.values()) {
            if (r.type.equals("sharedStrings")) readSharedStrings(r.path);
            else if (r.type.equals("styles")) readStyles(r.path);
        }
        XMLStreamReader xml = open(workbook);
        while (nextTag(xml)) {
            if (xml.getLocalName().equals("workbookPr")) dates1904 = "1".equals(attribute(xml, "date1904")) || "true".equals(attribute(xml, "date1904"));
            if (!xml.getLocalName().equals("sheet")) continue;
            for (int i = 0; i < xml.getAttributeCount(); i++) { // r:id, not to be confused with sheetId
                if (!xml.getAttributeLocalName(i).equals("id")) continue;
                Relation sheet = related.get(xml.getAttributeValue(i));
                if (sheet != null && sheet.type.equals("worksheet")) sheets.add(sheet.path);
            }
        }
    }

    /** Sheets in the order they appear in Excel. */
    Set<String> sheets() { return sheets; }

    Iterator<List<String>> rows(String sheet) throws XMLStreamException { return new Rows(open(sheet)); }

    static RuleException tooLarge() {
        return new RuleException("file", "Esta planilha é grande demais. Copie só os clientes para uma planilha nova e envie de novo.");
    }

    /** A few KB can become gigabytes, so it counts while unzipping and stops at the limit. */
    private void unzip(byte[] file) throws IOException {
        long total = 0;
        byte[] chunk = new byte[8192];
        try (var zip = new ZipArchiveInputStream(new ByteArrayInputStream(file))) {
            for (var entry = zip.getNextEntry(); entry != null; entry = zip.getNextEntry()) {
                boolean needed = entry.getName().endsWith(".xml") || entry.getName().endsWith(".rels");
                var content = new ByteArrayOutputStream();
                for (int n = zip.read(chunk); n >= 0; n = zip.read(chunk)) {
                    if ((total += n) > MAX_UNZIPPED_BYTES) throw tooLarge();
                    if (needed) content.write(chunk, 0, n);
                }
                if (needed) parts.put(entry.getName().replace('\\', '/').toLowerCase(), content.toByteArray());
            }
        }
    }

    private record Relation(String type, String path) {}

    /** Which other files a file of the zip points to. "" is the zip itself. */
    private Map<String, Relation> relations(String path) throws XMLStreamException {
        int slash = path.lastIndexOf('/') + 1;
        Map<String, Relation> result = new HashMap<>();
        XMLStreamReader xml = open(path.substring(0, slash) + "_rels/" + path.substring(slash) + ".rels");
        while (nextTag(xml)) {
            if (!xml.getLocalName().equals("Relationship") || "External".equals(attribute(xml, "TargetMode"))) continue;
            String type = attribute(xml, "Type"), target = attribute(xml, "Target");
            result.put(attribute(xml, "Id"), new Relation(type.substring(type.lastIndexOf('/') + 1),
                    URI.create("/" + path).resolve(target.replace(" ", "%20")).getPath().substring(1)));
        }
        return result;
    }

    private void readSharedStrings(String path) throws XMLStreamException {
        XMLStreamReader xml = open(path);
        while (nextTag(xml)) {
            if (!xml.getLocalName().equals("si")) continue;
            if (sharedStrings.size() == MAX_SHARED_STRINGS) throw tooLarge();
            sharedStrings.add(text(xml, "si"));
        }
    }

    private void readStyles(String path) throws XMLStreamException {
        Map<Integer, String> formats = new HashMap<>();
        boolean cellStyles = false;
        int style = 0;
        XMLStreamReader xml = open(path);
        while (nextTag(xml)) {
            switch (xml.getLocalName()) {
                case "numFmt" -> formats.putIfAbsent(number(attribute(xml, "numFmtId")), attribute(xml, "formatCode"));
                case "cellXfs" -> cellStyles = true;
                case "cellStyles", "dxfs" -> cellStyles = false;
                case "xf" -> {
                    if (!cellStyles) continue;
                    int format = number(attribute(xml, "numFmtId"));
                    dateStyles.set(style++, DateUtil.isADateFormat(format, formats.get(format)));
                }
                default -> {}
            }
        }
    }

    private class Rows implements Iterator<List<String>> {
        private final XMLStreamReader xml;
        private boolean ready;

        Rows(XMLStreamReader xml) { this.xml = xml; }

        @Override
        public boolean hasNext() {
            try {
                while (!ready && nextTag(xml)) ready = xml.getLocalName().equals("row");
                return ready;
            } catch (XMLStreamException e) {
                throw new IllegalArgumentException(e);
            }
        }

        @Override
        public List<String> next() {
            if (!hasNext()) throw new NoSuchElementException();
            ready = false;
            List<String> cells = new ArrayList<>();
            try {
                int column = 0;
                while (nextTagInside(xml, "row")) {
                    if (!xml.getLocalName().equals("c")) continue;
                    String reference = attribute(xml, "r");
                    if (reference != null) column = columnOf(reference);
                    String value = column < MAX_COLUMNS ? cell() : "";
                    if (!value.isEmpty()) {
                        while (cells.size() <= column) cells.add("");
                        cells.set(column, value);
                    }
                    column++;
                }
            } catch (XMLStreamException e) {
                throw new IllegalArgumentException(e);
            }
            return cells;
        }

        private String cell() throws XMLStreamException {
            String type = attribute(xml, "t"), style = attribute(xml, "s"), value = "";
            while (nextTagInside(xml, "c")) {
                if (xml.getLocalName().equals("is")) value = text(xml, "is");
                else if (xml.getLocalName().equals("v")) value = shorten(xml.getElementText());
            }
            if (value.isEmpty()) return "";
            return switch (type == null ? "n" : type) {
                case "s" -> sharedStrings.get(number(value.strip()));
                case "b" -> value.equals("1") ? "TRUE" : "FALSE";
                case "n" -> numeric(Double.parseDouble(value), style == null ? 0 : number(style));
                default -> unescape(value); // text typed in the cell or calculated by a formula
            };
        }

        private String numeric(double value, int style) {
            if (dateStyles.get(style) && DateUtil.isValidExcelDate(value)) return DateUtil.getLocalDateTime(value, dates1904).format(DATE);
            return BigDecimal.valueOf(value).stripTrailingZeros().toPlainString(); // keeps phones from becoming 2.19E+10
        }
    }

    /** "C7" is column 2. */
    private static int columnOf(String reference) {
        int column = 0;
        for (int i = 0; i < reference.length() && Character.isLetter(reference.charAt(i)) && column <= MAX_COLUMNS; i++)
            column = column * 26 + Character.toUpperCase(reference.charAt(i)) - 'A' + 1;
        return column - 1;
    }

    /** Joins the pieces of a text with mixed formatting, leaving out the pronunciation guide used in Japanese. */
    private static String text(XMLStreamReader xml, String element) throws XMLStreamException {
        String result = "";
        boolean pronunciation = false;
        while (true) {
            int event = xml.next();
            if (event == XMLStreamConstants.END_ELEMENT) {
                if (xml.getLocalName().equals(element)) return unescape(result);
                if (xml.getLocalName().equals("rPh")) pronunciation = false;
            } else if (event == XMLStreamConstants.START_ELEMENT) {
                if (xml.getLocalName().equals("rPh")) pronunciation = true;
                else if (xml.getLocalName().equals("t") && !pronunciation) result = shorten(result + shorten(xml.getElementText()));
            }
        }
    }

    private static String shorten(String text) { return text.length() > MAX_CELL_LENGTH ? text.substring(0, MAX_CELL_LENGTH) : text; }

    private static String unescape(String text) {
        return !text.contains("_x") ? text
                : ESCAPED.matcher(text).replaceAll(m -> Matcher.quoteReplacement(String.valueOf((char) Integer.parseInt(m.group(1), 16)))).replace("\0", ""); // PostgreSQL does not accept \0
    }

    private XMLStreamReader open(String path) throws XMLStreamException {
        byte[] content = parts.get(path.toLowerCase());
        if (content == null) throw new IllegalArgumentException("Missing part of the spreadsheet");
        return xmlFactory.createXMLStreamReader(new ByteArrayInputStream(content));
    }

    private static boolean nextTag(XMLStreamReader xml) throws XMLStreamException {
        while (xml.hasNext()) if (xml.next() == XMLStreamConstants.START_ELEMENT) return true;
        return false;
    }

    /** Like nextTag, but stops at the end of the given element. */
    private static boolean nextTagInside(XMLStreamReader xml, String element) throws XMLStreamException {
        while (true) {
            int event = xml.next();
            if (event == XMLStreamConstants.START_ELEMENT) return true;
            if (event == XMLStreamConstants.END_ELEMENT && xml.getLocalName().equals(element)) return false;
        }
    }

    private static String attribute(XMLStreamReader xml, String name) { return xml.getAttributeValue(null, name); }

    private static int number(String text) { return text == null ? 0 : Integer.parseInt(text); }
}
