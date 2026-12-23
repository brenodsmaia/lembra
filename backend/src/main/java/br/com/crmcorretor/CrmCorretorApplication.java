package br.com.crmcorretor;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Módulos (cada pacote é um): acesso (login), periodos, pessoas, empresas, agenda e exemplos.
 * "agenda" consulta "pessoas" e "empresas"; o contrário nunca acontece.
 */
@SpringBootApplication
public class CrmCorretorApplication {
    public static void main(String[] args) {
        SpringApplication.run(CrmCorretorApplication.class, args);
    }
}
