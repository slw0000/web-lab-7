package web.lab.backend.router;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import web.lab.backend.dto.realtime.StudentImportError;
import web.lab.backend.dto.realtime.StudentImportRequest;
import web.lab.backend.service.StudentImportService;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import web.lab.backend.exception.StudentImportRejectedException;
import java.util.Map;
import java.util.List;

@Path("/internal/student-imports")
@RolesAllowed("ADMIN")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class StudentImportHandler {

    @Inject
    private StudentImportService studentImportService;

    @Inject
    private JsonWebToken jwt;

    @POST
    @Path("/validate")
    public List<StudentImportError> validate(@NotNull @Valid StudentImportRequest request) {
        return studentImportService.validate(request);
    }

    @POST
    @Path("/commit")
    public Response save(@NotNull @Valid StudentImportRequest request) {
        long actorId = Long.parseLong(jwt.getSubject());
        String actorUsername = jwt.getClaim("upn");

        try {
            int created = studentImportService.save(request, actorId, actorUsername);
            return Response.status(Response.Status.CREATED)
                    .entity(Map.of("created", created))
                    .build();
        } catch (StudentImportRejectedException exception) {
            var errors = exception.getErrors();
            boolean hasConflict = errors.stream()
                    .anyMatch(error -> "ISU_TAKEN".equals(error.code()));

            return Response.status(hasConflict ? 409 : 422)
                    .entity(errors)
                    .build();
        }
    }
}