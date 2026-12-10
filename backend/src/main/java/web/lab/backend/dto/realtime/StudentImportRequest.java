package web.lab.backend.dto.realtime;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import web.lab.backend.dto.students.CreateStudentDTO;

import java.util.List;

public record StudentImportRequest(
        @NotNull @Size(min = 1, max = 1000) List<@NotNull @Valid Row> rows) {
    public record Row(@Min(2) int line, @NotNull CreateStudentDTO student) {
    }
}