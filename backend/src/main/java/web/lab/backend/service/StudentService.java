package web.lab.backend.service;

import jakarta.transaction.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import web.lab.backend.dto.response.StudentResponse;
import web.lab.backend.dto.response.StudentsPage;
import web.lab.backend.dto.students.*;
import web.lab.backend.repository.StudentOutboxRepository;
import web.lab.backend.repository.StudentRepository;
import jooq.generated.enums.StudentAction;
import jakarta.enterprise.event.Event;
import web.lab.backend.service.StudentOutboxTrigger.OutboxReady;
import jakarta.ws.rs.ClientErrorException;
import web.lab.backend.dto.realtime.StudentImportError;
import web.lab.backend.dto.realtime.StudentImportRequest;
import web.lab.backend.exception.StudentImportRejectedException;
import java.util.List;

@ApplicationScoped
public class StudentService {

    private static final Logger log = LoggerFactory.getLogger(StudentService.class);

    @Inject
    StudentRepository studentRepository;

    @Inject
    private StudentOutboxRepository studentOutboxRepository;

    @Inject
    private Event<OutboxReady> outboxReady;

    private <T> List<T> listOrNull(T value) {
        return value == null ? null : List.of(value);
    }

    public QueryFilterDTO convertToQuery(GetFilterDTO getFilter) {
        return new QueryFilterDTO(
                getFilter.getName(),
                getFilter.getSurname(),
                getFilter.getPatronymic(),
                getFilter.getIsuId(),
                listOrNull(getFilter.getGroup()),
                listOrNull(getFilter.getDormitoryNumber()),
                listOrNull(getFilter.getRoom()),
                getFilter.getMoveInDateFrom(),
                getFilter.getMoveInDateTo(),
                getFilter.getForeigner(),
                getFilter.getSortBy(),
                getFilter.getOrder(),
                getFilter.getPage(),
                getFilter.getLimit());
    }

    @Transactional
    public int createBatch(
            List<StudentImportRequest.Row> rows, long actorId, String actorUsername) {
        for (var row : rows) {
            try {
                createWithOutbox(row.student(), actorId, actorUsername);
            } catch (ClientErrorException exception) {
                if (exception.getResponse().getStatus() != 409) {
                    throw exception;
                }

                throw new StudentImportRejectedException(List.of(new StudentImportError(
                        row.line(), "isuId", "ISU_TAKEN",
                        "ИСУ уже занят: " + row.student().isuId())));
            }
        }

        outboxReady.fire(new OutboxReady());
        return rows.size();
    }

    private StudentInfoDTO createWithOutbox(
            CreateStudentDTO createInfo, long actorId, String actorUsername) {
        StudentInfoDTO student = studentRepository.createStudent(createInfo);
        studentOutboxRepository.add(
                StudentAction.CREATED, student.id(), actorId, actorUsername, student.isuId());
        return student;
    }

    public StudentsPage getAll(QueryFilterDTO filterParams) {
        log.info("Бизнес-логика: Запрос на получение списка студентов с фильтрами.");
        List<StudentInfoDTO> students = studentRepository.getAllStudents(filterParams);

        int studentsCount = studentRepository.countStudents(filterParams);
        Integer totalPages = null;

        if (filterParams.limit() != null) {
            totalPages = (int) Math.ceil(
                    (double) studentsCount / filterParams.limit());
        }

        return new StudentsPage(
                "All students list",
                studentsCount,
                totalPages,
                filterParams.page(),
                filterParams.limit(),
                students);
    }

    public StudentResponse getById(Long id) {
        log.info("Бизнес-логика: Поиск студента по ID: {}", id);
        StudentInfoDTO studentInfo = studentRepository.getStudentById(id);
        return new StudentResponse(
                String.format("Student with id=%d", id),
                id,
                studentInfo);
    }

    @Transactional
    public StudentResponse createNew(CreateStudentDTO createInfo, long actorId, String actorUsername) {
        log.info("Бизнес-логика: Создание нового студента.");
        StudentInfoDTO studentInfo = createWithOutbox(createInfo, actorId, actorUsername);
        outboxReady.fire(new OutboxReady());
        return new StudentResponse(
                "Student was added succesfully",
                studentInfo.id(),
                studentInfo);
    }

    @Transactional
    public void deleteById(Long id, Long actorId, String actorUsername) {
        log.info("Бизнес-логика: Удаление студента с ID: {}", id);

        String studentIsuId = studentRepository.deleteStudent(id);
        studentOutboxRepository.add(
                StudentAction.DELETED, id, actorId, actorUsername, studentIsuId);
        outboxReady.fire(new OutboxReady());
    }

    @Transactional
    public StudentResponse patchById(Long id, StudentPatchDTO patchInfo, Long actorId, String actorUsername) {
        log.info("Бизнес-логика: Частичное обновление данных студента с ID: {}", id);
        studentRepository.editStudent(id, patchInfo);
        StudentInfoDTO studentInfo = studentRepository.getStudentById(id);
        studentOutboxRepository.add(
                StudentAction.UPDATED, id, actorId, actorUsername, studentInfo.isuId());
        outboxReady.fire(new OutboxReady());
        return new StudentResponse(
                String.format("Student with id=%d", id),
                id,
                studentInfo);
    }

}
