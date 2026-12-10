package web.lab.backend.dto.realtime;

import jakarta.json.bind.annotation.JsonbNillable;
import jooq.generated.tables.records.StudentOutboxRecord;

@JsonbNillable
public record StudentEventDTO(
        String eventId,
        String action,
        String studentId,
        String actorId,
        String occurredAt,
        String actorUsername,
        String studentIsuId) {
    public static StudentEventDTO fromRecord(StudentOutboxRecord record) {
        return new StudentEventDTO(
                record.getEventId().toString(),
                record.getAction().getLiteral(),
                record.getStudentId().toString(),
                record.getActorId().toString(),
                record.getOccurredAt().toInstant().toString(),
                record.getActorUsername(),
                record.getStudentIsuId());
    }
}