package web.lab.backend.service;

import org.slf4j.LoggerFactory;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import jakarta.annotation.PreDestroy;
import jakarta.ejb.Singleton;
import jakarta.ejb.TransactionAttribute;
import jakarta.ejb.TransactionAttributeType;
import jakarta.inject.Inject;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.client.Client;
import jakarta.ws.rs.client.ClientBuilder;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Response;
import web.lab.backend.dto.realtime.StudentEventDTO;
import web.lab.backend.repository.StudentOutboxRepository;
import jakarta.ejb.Asynchronous;
import jakarta.ejb.Schedule;
import jooq.generated.tables.records.StudentOutboxRecord;

@Singleton
@TransactionAttribute(TransactionAttributeType.NOT_SUPPORTED)
public class StudentOutboxSender {

    private static final Logger log = LoggerFactory.getLogger(StudentOutboxSender.class);

    private final Client client = ClientBuilder.newBuilder().connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(5, TimeUnit.SECONDS).build();

    private final String endpoint = System.getenv().getOrDefault(
            "NODE_STUDENT_EVENTS_URL",
            "http://localhost:3001/internal/student-events");

    @Inject
    private StudentOutboxRepository outboxRepository;

    @Asynchronous
    public void sendAfterCommit() {
        sendBatch();
    }

    @Schedule(second = "*/5", minute = "*", hour = "*", persistent = false)
    public void retryPending() {
        sendBatch();
    }

    private void sendBatch() {
        for (StudentOutboxRecord event : outboxRepository.findPending(10)) {
            if (!send(event)) {
                return;
            }

            outboxRepository.markDelivered(event.getEventId());
        }
    }

    private boolean send(StudentOutboxRecord event) {
        StudentEventDTO payload = StudentEventDTO.fromRecord(event);

        try (Response response = client.target(endpoint).request().post(Entity.json(payload))) {
            int status = response.getStatus();

            if (status == 204) {
                return true;
            }

            log.warn("Node.js вернул HTTP {} для события {}", status, event.getEventId());
        } catch (ProcessingException e) {
            log.warn("Не удалось отправить событие {}: {}", event.getEventId(), e.toString());
        }

        return false;
    }

    @PreDestroy
    void closeClient() {
        client.close();
    }

}
