package web.lab.backend.repository;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jooq.generated.enums.StudentAction;
import jooq.generated.tables.records.StudentOutboxRecord;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.jooq.DSLContext;

import static jooq.generated.tables.StudentOutbox.STUDENT_OUTBOX;

@ApplicationScoped
public class StudentOutboxRepository {

    @Inject
    private DSLContext dsl;

    public void add(
            StudentAction action,
            long studentId,
            long actorId,
            String actorUsername,
            String studentIsuId) {
        dsl.insertInto(STUDENT_OUTBOX)
                .set(STUDENT_OUTBOX.ACTION, action)
                .set(STUDENT_OUTBOX.STUDENT_ID, studentId)
                .set(STUDENT_OUTBOX.ACTOR_ID, actorId)
                .set(STUDENT_OUTBOX.ACTOR_USERNAME, actorUsername)
                .set(STUDENT_OUTBOX.STUDENT_ISU_ID, studentIsuId)
                .execute();
    }

    public List<StudentOutboxRecord> findPending(int limit) {
        return dsl.selectFrom(STUDENT_OUTBOX)
                .where(STUDENT_OUTBOX.DELIVERED_AT.isNull())
                .orderBy(STUDENT_OUTBOX.EVENT_ID.asc())
                .limit(limit)
                .fetch();
    }

    public void markDelivered(long eventId) {
        dsl.update(STUDENT_OUTBOX)
                .set(STUDENT_OUTBOX.DELIVERED_AT, OffsetDateTime.now(ZoneOffset.UTC))
                .where(STUDENT_OUTBOX.EVENT_ID.eq(eventId))
                .and(STUDENT_OUTBOX.DELIVERED_AT.isNull())
                .execute();
    }

    public List<StudentOutboxRecord> findHistory(Long before, int limit) {
        return dsl.selectFrom(STUDENT_OUTBOX)
                .where(before == null
                        ? org.jooq.impl.DSL.noCondition()
                        : STUDENT_OUTBOX.EVENT_ID.lt(before))
                .orderBy(STUDENT_OUTBOX.EVENT_ID.desc())
                .limit(limit)
                .fetch();
    }
}