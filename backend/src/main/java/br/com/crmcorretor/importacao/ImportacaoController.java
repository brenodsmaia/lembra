package br.com.crmcorretor.importacao;

import br.com.crmcorretor.acesso.CorretorLogado;
import br.com.crmcorretor.importacao.ImportacaoService.Resultado;
import br.com.crmcorretor.importacao.LeitorDePlanilha.Leitura;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Caminho da importação: ler (foto ou planilha), conferir na tela e só então gravar. */
@RestController
@RequestMapping("/api/importacao")
class ImportacaoController {
    record Lote(@NotEmpty(message = "Escolha pelo menos um cadastro.")
                @Size(max = LeitorDePlanilha.MAXIMO, message = "Envie no máximo 2000 cadastros por vez.") List<@NotNull Linha> linhas) {}

    private final LeitorDePlanilha planilhas;
    private final LeitorDeFoto fotos;
    private final ImportacaoService importacao;

    ImportacaoController(LeitorDePlanilha planilhas, LeitorDeFoto fotos, ImportacaoService importacao) {
        this.planilhas = planilhas;
        this.fotos = fotos;
        this.importacao = importacao;
    }

    @GetMapping
    Map<String, Boolean> opcoes() { return Map.of("fotoLigada", fotos.ligado()); }

    @GetMapping("/modelo")
    ResponseEntity<byte[]> modelo() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("modelo-crm.xlsx").build().toString())
                .body(planilhas.modelo());
    }

    @PostMapping("/planilha")
    Leitura planilha(@RequestParam MultipartFile arquivo) throws IOException { return planilhas.ler(arquivo.getBytes()); }

    @PostMapping("/foto")
    List<LeitorDeFoto.Lida> foto(@AuthenticationPrincipal CorretorLogado eu, @RequestParam MultipartFile arquivo) throws IOException {
        return fotos.ler(eu.id(), arquivo.getBytes());
    }

    @PostMapping("/conferir")
    Resultado conferir(@AuthenticationPrincipal CorretorLogado eu, @Valid @RequestBody Lote lote) {
        return importacao.conferir(eu.id(), lote.linhas());
    }

    @PostMapping
    Resultado gravar(@AuthenticationPrincipal CorretorLogado eu, @Valid @RequestBody Lote lote) {
        return importacao.gravar(eu.id(), lote.linhas());
    }
}
