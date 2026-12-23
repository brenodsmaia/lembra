package br.com.crmcorretor.empresas;

import br.com.crmcorretor.comum.Cnpj;
import br.com.crmcorretor.comum.Nascimento;
import br.com.crmcorretor.comum.Situacao;
import br.com.crmcorretor.comum.Telefone;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** O que o formulário de empresa envia. O aniversário é o do responsável. */
public record EmpresaDados(
        @NotBlank(message = "Informe o nome fantasia.") @Size(max = 120, message = "Use até 120 caracteres.") String nomeFantasia,
        @NotBlank(message = "Informe o CNPJ.") @Cnpj String cnpj,
        @Telefone String telefoneDecisor,
        @Telefone String telefoneRh,
        @Telefone String telefoneContato,
        @Size(max = 120, message = "Use até 120 caracteres.") String responsavel,
        @Nascimento String nascimento,
        @NotNull(message = "Escolha a situação.") Situacao situacao,
        LocalDate dataPlano,
        LocalDate ultimoContato,
        @Size(max = 80, message = "Use até 80 caracteres.") String operadora,
        @Size(max = 120, message = "Use até 120 caracteres.") String plano) {}
