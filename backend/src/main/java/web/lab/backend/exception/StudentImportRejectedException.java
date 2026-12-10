package web.lab.backend.exception;

import web.lab.backend.dto.realtime.StudentImportError;

import java.util.List;

public class StudentImportRejectedException extends RuntimeException {

    private final List<StudentImportError> errors;

    public StudentImportRejectedException(List<StudentImportError> errors) {
        this.errors = List.copyOf(errors);
    }

    public List<StudentImportError> getErrors() {
        return errors;
    }
}