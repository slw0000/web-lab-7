import type { StudentImportError } from "../types/StudentImport.js";

export function checkStudentImport(
    value: unknown,
): value is StudentImportError {
    return (
        typeof value === "object" &&
        value !== null &&
        "line" in value &&
        typeof value.line === "number" &&
        Number.isSafeInteger(value.line) &&
        value.line >= 2 &&
        "field" in value &&
        typeof value.field === "string" &&
        "code" in value &&
        typeof value.code === "string" &&
        "message" in value &&
        typeof value.message === "string"
    );
}
