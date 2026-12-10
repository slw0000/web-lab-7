package web.lab.backend.dto.response;

import jakarta.json.bind.annotation.JsonbNillable;
import web.lab.backend.dto.students.StudentInfoDTO;

import java.util.List;

@JsonbNillable
public record StudentExportPage(
        List<StudentInfoDTO> students,
        String nextAfter) {
}