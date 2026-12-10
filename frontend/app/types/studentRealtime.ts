export type StudentImportStatus =
    | 'awaiting_decision'
    | 'committing'
    | 'completed'
    | 'cancelled'
    | 'commit_unknown';

export interface StudentImportError {
    line: number;
    field: string;
    code: string;
    message: string;
}

export interface StudentImportJob {
    jobId: string;
    status: StudentImportStatus;
    total: number;
    created: number | null;
    currentErrors: StudentImportError[];
}

export type StudentJournalAction = 'CREATED' | 'UPDATED' | 'DELETED';

export interface StudentJournalEntry {
    eventId: string;
    action: StudentJournalAction;
    studentId: string;
    actorId: string;
    occurredAt: string;
    actorUsername: string | null;
    studentIsuId: string | null;
}
