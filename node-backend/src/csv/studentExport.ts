import { HttpError } from "../errors/HttpError.js";

export const studentCsvColumns = [
    "name",
    "surname",
    "patronymic",
    "group",
    "isuId",
    "dormitoryNumber",
    "room",
    "moveInDate",
    "foreigner",
    "notes",
];

export function toStudentCsvRow(student: unknown): string[] {
    if (
        typeof student !== "object" ||
        student === null ||
        Array.isArray(student)
    ) {
        throw new HttpError(502, "Invalid student in export response");
    }

    const fields = student as Record<string, unknown>;

    return studentCsvColumns.map((column) => {
        const value = fields[column];

        if (value === null || value === undefined) return "";
        if (
            typeof value === "string" ||
            typeof value === "number" ||
            typeof value === "boolean"
        ) {
            return String(value);
        }

        throw new HttpError(502, `Invalid export field: ${column}`);
    });
}
