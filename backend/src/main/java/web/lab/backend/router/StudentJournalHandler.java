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
import web.lab.backend.dto.realtime.StudentEventDTO;
import web.lab.backend.repository.StudentOutboxRepository;

import java.util.List;

@Path("/internal/student-journal")
@Produces(MediaType.APPLICATION_JSON)
@RolesAllowed("ADMIN")
public class StudentJournalHandler {

    @Inject
    private StudentOutboxRepository outboxRepository;

    @GET
    public List<StudentEventDTO> getHistory(
            @QueryParam("before") Long before,
            @DefaultValue("20") @QueryParam("limit") int limit) {
        if (limit < 1 || (before != null && before < 1)) {
            throw new BadRequestException("Invalid journal pagination");
        }

        return outboxRepository.findHistory(before, limit).stream()
                .map(StudentEventDTO::fromRecord)
                .toList();
    }
}