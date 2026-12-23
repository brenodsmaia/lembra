package br.com.crmcorretor.periodos;

import br.com.crmcorretor.acesso.CorretorLogado;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/periodos")
class PeriodosController {
    private final PeriodosService periodos;

    PeriodosController(PeriodosService periodos) { this.periodos = periodos; }

    @GetMapping
    Periodos ver(@AuthenticationPrincipal CorretorLogado eu) { return periodos.doCorretor(eu.id()); }

    @PutMapping
    Periodos salvar(@AuthenticationPrincipal CorretorLogado eu, @Valid @RequestBody Periodos novos) {
        return periodos.salvar(eu.id(), novos);
    }
}
