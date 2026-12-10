package web.lab.backend.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.enterprise.event.TransactionPhase;
import jakarta.inject.Inject;

@ApplicationScoped
public class StudentOutboxTrigger {

    public record OutboxReady() {
    };

    @Inject
    private StudentOutboxSender sender;

    public void afterCommit(
            @Observes(during = TransactionPhase.AFTER_SUCCESS) OutboxReady event) {
        sender.sendAfterCommit();
    }

}
