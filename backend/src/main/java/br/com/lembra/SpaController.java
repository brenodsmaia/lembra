package br.com.lembra;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Addresses that exist only in the frontend (React): return the page and let React show the right screen. They are in Portuguese because users see them. */
@Controller
class SpaController {
    @GetMapping({"/pessoas", "/empresas", "/importar", "/conta", "/privacidade", "/nova-senha", "/confirmar-email"})
    String pages() { return "forward:/index.html"; }
}
