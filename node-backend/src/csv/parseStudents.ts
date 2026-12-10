import { parse } from "csv-parse/sync";
import { HttpError } from "../errors/HttpError.js";
import type {
    StudentImportError,
    StudentImportRow,
} from "../types/StudentImport.js";

const requiredColumns = ["name", "surname", "group", "isuId", "foreigner"];
const allowedColumns = new Set([
    ...requiredColumns,
    "patronymic",
    "dormitoryNumber",
    "room",
    "moveInDate",
    "notes",
]);

const maxRows = 1000;
export const maxCsvBytes = 1024 * 1024;

interface CsvRecord {
    record: string[];
    raw: string;
}

export function parseStudents(file: Buffer) {
    if (file.length > maxCsvBytes) {
        throw new HttpError(413, "CSV-файл превышает 1 МБ");
    }

    let records: CsvRecord[];
    try {
        const csv = new TextDecoder("utf-8", { fatal: true }).decode(file);
        records = parse(csv, {
            raw: true,
            trim: true,
            relax_column_count: true,
            record_delimiter: ["\r\n", "\n", "\r"],
        }) as unknown as CsvRecord[];
    } catch (error) {
        throw new HttpError(400, "Не удалось прочитать CSV в UTF-8", {
            cause: error,
        });
    }

    const [header, ...data] = records;
    if (!header) {
        throw new HttpError(400, "CSV-файл пуст");
    }

    const columns = new Map(header.record.map((name, index) => [name, index]));
    if (
        columns.size !== header.record.length ||
        requiredColumns.some((name) => !columns.has(name)) ||
        header.record.some((name) => !allowedColumns.has(name))
    ) {
        throw new HttpError(400, "Некорректный заголовок CSV");
    }

    const rows: StudentImportRow[] = [];
    const errors: StudentImportError[] = [];
    let line = 1 + countLineBreaks(header.raw);
    let total = 0;

    for (const { record, raw } of data) {
        const recordLine = line;
        line += countLineBreaks(raw);

        if (!raw.trim()) continue;

        total += 1;
        if (total > maxRows) {
            throw new HttpError(400, `CSV содержит больше ${maxRows} записей`);
        }

        if (record.length !== columns.size) {
            errors.push({
                line: recordLine,
                field: "row",
                code: "COLUMN_COUNT",
                message: "Число полей не совпадает с заголовком",
            });
            continue;
        }

        const read = (field: string): string | null => {
            const index = columns.get(field);
            return index === undefined ? null : record[index].trim() || null;
        };

        const previousErrorCount = errors.length;
        const typed = <T>(
            field: string,
            convert: (value: string) => T | undefined,
        ) => {
            const value = read(field);
            if (value === null) return null;

            const result = convert(value);
            if (result === undefined) {
                errors.push({
                    line: recordLine,
                    field,
                    code: "INVALID_FIELD",
                    message: `Некорректное значение в колонке ${field}`,
                });
                return null;
            }

            return result;
        };

        const student: StudentImportRow["student"] = {
            name: read("name"),
            surname: read("surname"),
            patronymic: read("patronymic"),
            group: read("group"),
            isuId: read("isuId"),
            dormitoryNumber: typed("dormitoryNumber", parseInteger),
            room: typed("room", parseInteger),
            moveInDate: typed("moveInDate", parseDate),
            foreigner: typed("foreigner", parseBoolean),
            notes: read("notes"),
        };

        if (errors.length === previousErrorCount) {
            rows.push({ line: recordLine, student });
        }
    }

    if (total === 0) {
        throw new HttpError(400, "В CSV нет записей");
    }

    return { rows, errors, total };
}

const dateTemplate = /^\d{4}-\d{2}-\d{2}$/;
const intTemplate = /^-?\d+$/;
const lineBreaksTemplate = /\r\n|\r|\n/g;

function countLineBreaks(raw: string): number {
    return raw.match(lineBreaksTemplate)?.length ?? 0;
}

function parseInteger(value: string): number | undefined {
    if (!intTemplate.test(value)) return undefined;

    const number = Number(value);
    if (number >= -2147483648 && number <= 2147483647) {
        return number;
    }
}

function parseDate(value: string): string | undefined {
    if (!dateTemplate.test(value)) return undefined;

    const date = new Date(`${value}T00:00:00Z`);
    if (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    ) {
        return value;
    }
}

function parseBoolean(value: string): boolean | undefined {
    if (value === "true") return true;
    if (value === "false") return false;
}
