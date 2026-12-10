package web.lab.backend.exception;

import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import web.lab.backend.dto.response.ErrorResponse;

import java.util.List;

@Provider
public class BadRequestMapper implements ExceptionMapper<BadRequestException> {

    @Override
    public Response toResponse(BadRequestException exception) {
        var error = new ErrorResponse(
                exception.getMessage(),
                List.of());
        return Response.status(400)
                .type(MediaType.APPLICATION_JSON)
                .entity(error)
                .build();
    }
}
