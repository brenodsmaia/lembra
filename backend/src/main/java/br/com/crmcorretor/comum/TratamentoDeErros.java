package br.com.crmcorretor.comum;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/** Erros de formulário sempre chegam ao front como { mensagem, campos: { campo: mensagem } }. */
@RestControllerAdvice
class TratamentoDeErros {
    record Erro(String mensagem, Map<String, String> campos) {}

    @ExceptionHandler
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Erro invalido(MethodArgumentNotValidException e) {
        Map<String, String> campos = new LinkedHashMap<>();
        e.getFieldErrors().forEach(f -> campos.putIfAbsent(f.getField(), f.getDefaultMessage()));
        return new Erro("Confira os campos destacados.", campos);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Erro arquivoGrande() {
        return new Erro("O arquivo passa de 10 MB. Envie um menor.", Map.of());
    }

    /** Sem este tratamento, o Spring escreveria no log o trecho recebido, que pode ter senha ou dados de clientes. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Erro ilegivel() {
        return new Erro("Não entendi os dados enviados. Confira e tente de novo.", Map.of());
    }

    /** O banco recusou os dados, por exemplo por um caractere que ele não aceita. O Hibernate já registra o motivo no log. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Erro recusado() {
        return new Erro("Não foi possível usar estes dados. Confira e tente de novo.", Map.of());
    }

    /** O cadastro foi excluído por outro pedido enquanto este andava. */
    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    void excluidoAntes() {}

    @ExceptionHandler
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Erro regra(RegraException e) {
        return new Erro(e.getMessage(), Map.of(e.getCampo(), e.getMessage()));
    }
}
