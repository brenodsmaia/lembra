package br.com.crmcorretor.importacao;

import br.com.crmcorretor.comum.RegraException;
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

/** Lê .xlsx, .xls e .csv. As colunas podem estar em qualquer ordem: são reconhecidas pelo título. */
@Component
class LeitorDePlanilha {
    record Leitura(List<Linha> linhas, Set<String> colunasIgnoradas) {}

    static final int MAXIMO = 2000;
    private static final int MAXIMO_DESCOMPACTADO = 20_000_000; // bytes; 2000 cadastros ocupam cerca de 1 milhão
    private static final int MAXIMO_POR_CELULA = 500; // acima do limite de qualquer campo: a conferência ainda acusa o erro

    private static final Lock UMA_POR_VEZ = new ReentrantLock(true); // no limite, uma planilha Excel ocupa centenas de MB por cerca de 1 segundo

    /** Títulos aceitos para cada campo, sem acento, espaço ou pontuação. */
    private static final Map<String, String> TITULOS = new HashMap<>();
    static {
        titulos("nome", "nome", "nomecompleto", "cliente", "nomedocliente", "pessoa");
        titulos("nomeFantasia", "nomefantasia", "fantasia", "empresa", "nomedaempresa", "razaosocial");
        titulos("telefone", "telefone", "telefone1", "tel", "fone", "celular", "whatsapp", "zap", "telefonecelular");
        titulos("telefone2", "telefone2", "tel2", "celular2", "fixo", "telefonefixo", "outrotelefone");
        titulos("cnpj", "cnpj");
        titulos("telefoneDecisor", "telefonedodecisor", "telefonedecisor", "decisor");
        titulos("telefoneRh", "telefonedorh", "telefonerh", "rh");
        titulos("telefoneContato", "telefonedocontato", "telefonecontato", "contato");
        titulos("responsavel", "responsavel", "nomedoresponsavel");
        titulos("nascimento", "aniversario", "datadeaniversario", "aniversariodoresponsavel", "nascimentodoresponsavel", "datadenascimentodoresponsavel", "nascimento", "datadenascimento", "dtnascimento", "datanascimento");
        titulos("operadora", "operadora", "operadoradesaude", "seguradora", "convenio");
        titulos("plano", "plano", "nomedoplano", "planodesaude", "tipodeplano", "tipodoplano");
        titulos("situacao", "situacao", "status");
        titulos("dataPlano", "datadegeracaodoplano", "datadoplano", "dataplano", "iniciodoplano", "vigencia", "iniciodavigencia", "iniciovigencia");
        titulos("ultimoContato", "ultimocontato", "datadoultimocontato", "dataultimocontato");
    }

    private static void titulos(String campo, String... nomes) { for (String n : nomes) TITULOS.put(n, campo); }

    Leitura ler(byte[] arquivo) {
        List<Linha> linhas = new ArrayList<>();
        Set<String> ignoradas = new LinkedHashSet<>();
        boolean achouTitulos = ehExcel(arquivo) ? lerExcel(arquivo, linhas, ignoradas) : lerCsv(arquivo, linhas, ignoradas);
        if (!achouTitulos)
            throw new RegraException("arquivo", "Não encontrei os títulos das colunas. A primeira linha precisa ter, por exemplo, Nome e Telefone.");
        if (linhas.isEmpty()) throw new RegraException("arquivo", "A planilha não tem nenhum cadastro preenchido.");
        return new Leitura(linhas, ignoradas);
    }

    /** Lê uma linha por vez e para no limite, sem carregar a planilha inteira. Devolve se achou os títulos. */
    private static boolean converter(Iterator<List<String>> aba, List<Linha> destino, Set<String> ignoradas) {
        for (int i = 0; i < 10 && aba.hasNext(); i++) { // pode haver um cabeçalho antes dos títulos
            List<String> titulos = aba.next();
            List<String> campos = titulos.stream().map(t -> TITULOS.get(Linha.semAcento(t).replaceAll("[^a-z0-9]", ""))).toList();
            if ((!campos.contains("nome") && !campos.contains("nomeFantasia")) || campos.stream().filter(c -> c != null).count() < 2) continue;
            for (int c = 0; c < campos.size(); c++)
                if (campos.get(c) == null && !titulos.get(c).isBlank()) ignoradas.add(titulos.get(c).strip());
            while (aba.hasNext()) {
                List<String> linha = aba.next();
                Map<String, String> valores = new HashMap<>();
                for (int c = 0; c < Math.min(campos.size(), linha.size()); c++)
                    if (campos.get(c) != null && !linha.get(c).isBlank() && valores.putIfAbsent(campos.get(c), linha.get(c)) != null)
                        ignoradas.add(titulos.get(c).strip()); // duas colunas para o mesmo campo (Telefone e Celular): avisa que esta ficou de fora
                if (valores.isEmpty()) continue;
                if (destino.size() == MAXIMO) throw new RegraException("arquivo", "Envie no máximo " + MAXIMO + " cadastros por vez.");
                destino.add(Linha.de(valores));
            }
            return true;
        }
        return false;
    }

    private static String limpar(String texto) {
        return (texto.length() > MAXIMO_POR_CELULA ? texto.substring(0, MAXIMO_POR_CELULA) : texto).replace("\0", ""); // o PostgreSQL não aceita \0
    }

    private static boolean ehExcel(byte[] b) {
        return b.length > 4 && ((b[0] == 'P' && b[1] == 'K') || (b[0] == (byte) 0xD0 && b[1] == (byte) 0xCF));
    }

    /** Um .xlsx é um zip: poucos KB podem virar gigabytes na memória. Mede antes de abrir, lendo o zip como o POI lê. */
    private static void conferirTamanho(byte[] arquivo) throws IOException {
        long total = 0;
        byte[] bloco = new byte[8192];
        try (var zip = new ZipArchiveInputStream(new ByteArrayInputStream(arquivo))) {
            while (zip.getNextEntry() != null)
                for (int n = zip.read(bloco); n >= 0; n = zip.read(bloco))
                    if ((total += n) > MAXIMO_DESCOMPACTADO)
                        throw new RegraException("arquivo", "Esta planilha é grande demais. Copie só os clientes para uma planilha nova e envie de novo.");
        }
    }

    private static boolean lerExcel(byte[] arquivo, List<Linha> destino, Set<String> ignoradas) {
        UMA_POR_VEZ.lock();
        try (Workbook pasta = abrir(arquivo)) {
            DataFormatter formato = new DataFormatter();
            formato.setUseCachedValuesForFormulaCells(true);
            boolean achouTitulos = false;
            for (Sheet aba : pasta)
                achouTitulos |= converter(StreamSupport.stream(aba.spliterator(), false).map(linha -> celulas(linha, formato)).iterator(), destino, ignoradas);
            return achouTitulos;
        } catch (RegraException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw new RegraException("arquivo", "Não consegui abrir esta planilha. Confira se ela não tem senha e salve de novo como .xlsx.");
        } finally {
            UMA_POR_VEZ.unlock();
        }
    }

    private static Workbook abrir(byte[] arquivo) throws IOException {
        if (arquivo[0] == 'P') conferirTamanho(arquivo);
        return WorkbookFactory.create(new ByteArrayInputStream(arquivo));
    }

    private static List<String> celulas(Row linha, DataFormatter formato) {
        List<String> celulas = new ArrayList<>();
        for (int c = 0; c < Math.min(linha.getLastCellNum(), 60); c++) celulas.add(limpar(texto(linha.getCell(c), formato)));
        return celulas;
    }

    private static String texto(Cell celula, DataFormatter formato) {
        if (celula == null) return "";
        CellType tipo = celula.getCellType() == CellType.FORMULA ? celula.getCachedFormulaResultType() : celula.getCellType();
        if (tipo != CellType.NUMERIC) return formato.formatCellValue(celula);
        if (DateUtil.isCellDateFormatted(celula))
            return celula.getLocalDateTimeCellValue().format(DateTimeFormatter.ofPattern("dd/MM/uuuu"));
        return new BigDecimal(celula.getNumericCellValue()).stripTrailingZeros().toPlainString(); // telefone sem virar 2,19E+10
    }

    private static boolean lerCsv(byte[] arquivo, List<Linha> destino, Set<String> ignoradas) {
        String texto = decodificar(arquivo);
        String primeira = texto.lines().findFirst().orElse("");
        char separador = ';';
        for (char c : new char[] {',', '\t'})
            if (contar(primeira, c) > contar(primeira, separador)) separador = c;
        try (var csv = CSVFormat.DEFAULT.builder().setDelimiter(separador).get().parse(new StringReader(texto))) {
            return converter(csv.stream().map(r -> r.stream().map(LeitorDePlanilha::limpar).toList()).iterator(), destino, ignoradas);
        } catch (RegraException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw new RegraException("arquivo", "Não consegui ler este arquivo. Envie uma planilha .xlsx, .xls ou .csv.");
        }
    }

    private static long contar(String texto, char c) { return texto.chars().filter(x -> x == c).count(); }

    /** O Excel brasileiro costuma salvar CSV em Windows-1252, não em UTF-8. */
    private static String decodificar(byte[] b) {
        try {
            return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b)).toString().replace("\uFEFF", "");
        } catch (CharacterCodingException e) {
            return new String(b, Charset.forName("windows-1252"));
        }
    }

    /** Planilha em branco para o corretor preencher. */
    byte[] modelo() {
        Map<String, List<String>> abas = Map.of(
                "Pessoas", Arrays.asList("Nome", "Telefone", "Telefone 2", "Data de nascimento", "Situação", "Operadora", "Plano",
                        "Data de geração do plano", "Último contato"),
                "Empresas", Arrays.asList("Nome fantasia", "CNPJ", "Telefone do decisor", "Telefone do RH", "Telefone do contato",
                        "Nome do responsável", "Nascimento do responsável", "Situação", "Operadora", "Plano", "Data de geração do plano", "Último contato"));
        try (Workbook pasta = new XSSFWorkbook(); var saida = new ByteArrayOutputStream()) {
            var negrito = pasta.createFont();
            negrito.setBold(true);
            var titulo = pasta.createCellStyle();
            titulo.setFont(negrito);
            var comoTexto = pasta.createCellStyle(); // evita que o Excel mude telefones, CNPJ e datas
            comoTexto.setDataFormat(pasta.createDataFormat().getFormat("@"));
            for (String nome : List.of("Pessoas", "Empresas")) {
                Sheet aba = pasta.createSheet(nome);
                Row linha = aba.createRow(0);
                List<String> colunas = abas.get(nome);
                for (int c = 0; c < colunas.size(); c++) {
                    Cell celula = linha.createCell(c);
                    celula.setCellValue(colunas.get(c));
                    celula.setCellStyle(titulo);
                    aba.setDefaultColumnStyle(c, comoTexto);
                    aba.setColumnWidth(c, 26 * 256);
                }
                aba.createFreezePane(0, 1);
            }
            pasta.write(saida);
            return saida.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
