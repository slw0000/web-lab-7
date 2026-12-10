export type StudentEvent = {
    eventId: string;
    action: "CREATED" | "UPDATED" | "DELETED";
    studentId: string;
    actorId: string;
    occurredAt: string;
    actorUsername: string | null;
    studentIsuId: string | null;
};
