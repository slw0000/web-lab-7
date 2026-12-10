package web.lab.backend.dto.realtime;

public record StudentImportError(
        int line,
        String field,
        String code,
        String message) {
}