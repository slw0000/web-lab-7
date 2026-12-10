package web.lab.backend.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.validation.Validator;
import jakarta.ws.rs.BadRequestException;
import web.lab.backend.dto.realtime.StudentImportError;
import web.lab.backend.dto.realtime.StudentImportRequest;
import web.lab.backend.repository.StudentRepository;
import web.lab.backend.exception.StudentImportRejectedException;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@ApplicationScoped
public class StudentImportService {

    @Inject
    private Validator validator;

    @Inject
    private StudentRepository studentRepository;

    @Inject
    private StudentService studentService;

    public int save(StudentImportRequest request, long actorId, String actorUsername) {
        var errors = validate(request);
        if (!errors.isEmpty()) {
            throw new StudentImportRejectedException(errors);
        }

        return studentService.createBatch(request.rows(), actorId, actorUsername);
    }

    public List<StudentImportError> validate(StudentImportRequest request) {
        var errors = new ArrayList<StudentImportError>();
        var candidates = new ArrayList<StudentImportRequest.Row>();
        Set<String> isuIds = new HashSet<>();
        int previousLine = 1;

        for (var row : request.rows()) {
            if (row.line() <= previousLine) {
                throw new BadRequestException("CSV line numbers must be strictly increasing");
            }
            previousLine = row.line();

            var violations = validator.validate(row.student());
            if (!violations.isEmpty()) {
                for (var violation : violations) {
                    errors.add(new StudentImportError(
                            row.line(),
                            violation.getPropertyPath().toString(),
                            "INVALID_FIELD",
                            violation.getMessage()));
                }
                continue;
            }

            candidates.add(row);
            isuIds.add(row.student().isuId());
        }

        Set<String> existing = studentRepository.findExistingIsuIds(isuIds);
        Set<String> seen = new HashSet<>();

        for (var row : candidates) {
            String isuId = row.student().isuId();

            if (existing.contains(isuId)) {
                errors.add(new StudentImportError(
                        row.line(), "isuId", "ISU_TAKEN", "ИСУ уже занят: " + isuId));
            } else if (!seen.add(isuId)) {
                errors.add(new StudentImportError(
                        row.line(), "isuId", "DUPLICATE_ISU", "ИСУ повторяется в файле: " + isuId));
            }
        }

        errors.sort(Comparator.comparingInt(StudentImportError::line)
                .thenComparing(StudentImportError::field)
                .thenComparing(StudentImportError::message));

        return errors;
    }
}