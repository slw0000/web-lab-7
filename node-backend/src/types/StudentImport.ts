export interface StudentImportRow {
    line: number;
    student: {
        name: string | null;
        surname: string | null;
        patronymic: string | null;
        group: string | null;
        isuId: string | null;
        dormitoryNumber: number | null;
        room: number | null;
        moveInDate: string | null;
        foreigner: boolean | null;
        notes: string | null;
    };
}

export interface StudentImportError {
    line: number;
    field: string;
    code: string;
    message: string;
}
