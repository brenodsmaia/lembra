package br.com.crmcorretor;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Endereços que existem só no front (React): devolve a página e o React mostra a tela certa. */
@Controller
class TelasController {
    @GetMapping({"/pessoas", "/empresas", "/importar"})
    String telas() { return "forward:/index.html"; }
}
