package web.lab.backend.router;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import web.lab.backend.dto.response.StudentExportPage;
import web.lab.backend.repository.StudentRepository;

@Path("/internal/student-exports")
@Produces(MediaType.APPLICATION_JSON)
@RolesAllowed("ADMIN")
public class StudentExportHandler {

    @Inject
    private StudentRepository studentRepository;

    @GET
    public StudentExportPage getPage(
            @QueryParam("after") @DefaultValue("0") long after,
            @QueryParam("limit") @DefaultValue("1000") int limit) {
        if (after < 0 || limit < 1 || limit > 1000) {
            throw new BadRequestException("Invalid student export pagination");
        }

        var students = studentRepository.findForExport(after, limit + 1);
        if (students.size() <= limit) {
            return new StudentExportPage(students, null);
        }

        String nextAfter = students.get(limit - 1).id().toString();
        return new StudentExportPage(students.subList(0, limit), nextAfter);
    }
}