package br.com.crmcorretor.pessoas;

import br.com.crmcorretor.comum.Nascimento;
import br.com.crmcorretor.comum.Situacao;
import br.com.crmcorretor.comum.Telefone;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** O que o formulário de pessoa envia. */
public record PessoaDados(
        @NotBlank(message = "Informe o nome.") @Size(max = 120, message = "Use até 120 caracteres.") String nome,
        @NotBlank(message = "Informe o telefone.") @Telefone String telefone,
        @Telefone String telefone2,
        @Nascimento String nascimento,
        @NotNull(message = "Escolha a situação.") Situacao situacao,
        LocalDate dataPlano,
        LocalDate ultimoContato,
        @Size(max = 80, message = "Use até 80 caracteres.") String operadora,
        @Size(max = 120, message = "Use até 120 caracteres.") String plano) {}
