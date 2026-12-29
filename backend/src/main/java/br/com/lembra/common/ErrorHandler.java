package br.com.lembra.common;

import br.com.lembra.security.BodyTooLargeException;
import br.com.lembra.security.TooManyAttemptsException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/** Form errors always reach the frontend as { message, fields: { field: message } }. */
@RestControllerAdvice
class ErrorHandler {
    record ErrorResponse(String message, Map<String, String> fields) {}

    @ExceptionHandler
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorResponse invalid(MethodArgumentNotValidException e) {
        Map<String, String> fields = new LinkedHashMap<>();
        e.getFieldErrors().forEach(f -> fields.putIfAbsent(f.getField(), f.getDefaultMessage()));
        return new ErrorResponse("Confira os campos destacados.", fields);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorResponse fileTooLarge() {
        return new ErrorResponse("O arquivo passa de 10 MB. Envie um menor.", Map.of());
    }

    @ExceptionHandler(BodyTooLargeException.class)
    @ResponseStatus(HttpStatus.CONTENT_TOO_LARGE)
    ErrorResponse bodyTooLarge() {
        return new ErrorResponse("São dados demais para enviar de uma vez. Envie menos e tente de novo.", Map.of());
    }

    @ExceptionHandler(TooManyAttemptsException.class)
    @ResponseStatus(HttpStatus.TOO_MANY_REQUESTS)
    ErrorResponse tooManyAttempts() {
        return new ErrorResponse("Muitas tentativas. Tente de novo em 15 minutos.", Map.of());
    }

    /** Without this, Spring would log the received text, which may contain a password or client data. */
    @ExceptionHandler
    ResponseEntity<ErrorResponse> unreadable(HttpMessageNotReadableException e) {
        if (e.contains(BodyTooLargeException.class)) // the limit was reached in the middle of a field
            return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE).body(bodyTooLarge());
        return ResponseEntity.badRequest().body(new ErrorResponse("Não entendi os dados enviados. Confira e tente de novo.", Map.of()));
    }

    /** The database refused the data, for example because of an unsupported character. Hibernate already logs the reason. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorResponse rejected() {
        return new ErrorResponse("Não foi possível usar estes dados. Confira e tente de novo.", Map.of());
    }

    /** No such record for this broker, or another request deleted it while this one was running. No body in either case. */
    @ExceptionHandler({NotFoundException.class, ObjectOptimisticLockingFailureException.class})
    @ResponseStatus(HttpStatus.NOT_FOUND)
    void notFound() {}

    record ConflictResponse(String message, Map<String, String> fields, Object current) {}

    /** Nothing was saved. "current" is the record as it is now, for the broker to choose what to keep. */
    @ExceptionHandler
    @ResponseStatus(HttpStatus.CONFLICT)
    ConflictResponse changedElsewhere(ConflictException e) {
        return new ConflictResponse(e.getMessage(), e.getFields(), e.getCurrent());
    }

    @ExceptionHandler
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorResponse ruleBroken(RuleException e) {
        return new ErrorResponse(e.getMessage(), Map.of(e.getField(), e.getMessage()));
    }
}
