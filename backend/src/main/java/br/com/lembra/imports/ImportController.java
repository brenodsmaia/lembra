package br.com.lembra.imports;

import br.com.lembra.auth.LoggedInBroker;
import br.com.lembra.imports.ImportService.ImportResult;
import br.com.lembra.imports.SpreadsheetReader.ParsedFile;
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

/** Import flow: read (photo or spreadsheet), review on screen and only then save. */
@RestController
@RequestMapping("/api/imports")
class ImportController {
    record Batch(@NotEmpty(message = "Escolha pelo menos um cadastro.")
                 @Size(max = SpreadsheetReader.MAX_ROWS, message = "Envie no máximo 2000 cadastros por vez.") List<@NotNull ImportRow> rows) {}

    private final SpreadsheetReader spreadsheets;
    private final PhotoReader photos;
    private final ImportService imports;

    ImportController(SpreadsheetReader spreadsheets, PhotoReader photos, ImportService imports) {
        this.spreadsheets = spreadsheets;
        this.photos = photos;
        this.imports = imports;
    }

    @GetMapping
    Map<String, Boolean> options() { return Map.of("photoEnabled", photos.enabled()); }

    @GetMapping("/template")
    ResponseEntity<byte[]> template() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("modelo-crm.xlsx").build().toString())
                .body(spreadsheets.template());
    }

    @PostMapping("/spreadsheet")
    ParsedFile spreadsheet(@RequestParam MultipartFile file) throws IOException { return spreadsheets.read(file.getBytes()); }

    @PostMapping("/photo")
    List<PhotoReader.PhotoRow> photo(@AuthenticationPrincipal LoggedInBroker me, @RequestParam MultipartFile file) throws IOException {
        return photos.read(me.id(), file.getBytes());
    }

    @PostMapping("/review")
    ImportResult review(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody Batch batch) {
        return imports.review(me.id(), batch.rows());
    }

    @PostMapping
    ImportResult save(@AuthenticationPrincipal LoggedInBroker me, @Valid @RequestBody Batch batch) {
        return imports.save(me.id(), batch.rows());
    }
}
