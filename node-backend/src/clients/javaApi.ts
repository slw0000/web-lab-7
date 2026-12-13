import { HttpError } from "../errors/HttpError.js";
import type {
    StudentImportError,
    StudentImportRow,
} from "../types/StudentImport.js";
import { checkStudentImport } from "../validation/studentImport.js";

const javaApi = process.env.JAVA_API_BASE_URL ?? "http://localhost:8080/api/";

export function getJavaJson(
    path: string,
    authorization: string,
    query: URLSearchParams,
): Promise<unknown> {
    const url = new URL(path, javaApi);
    url.search = query.toString();

    return requestJavaJson(url, authorization);
}

async function requestJavaJson(
    url: URL,
    authorization: string,
    options: RequestInit = {},
    acceptedStatuses: readonly number[] = [],
): Promise<unknown> {
    const headers = new Headers(options.headers);
    headers.set("Authorization", authorization);
    headers.set("Accept", "application/json");

    try {
        const response = await fetch(url, {
            ...options,
            headers,
            signal: options.signal ?? AbortSignal.timeout(3000),
        });
        if (!response.ok && !acceptedStatuses.includes(response.status)) {
            await response.body?.cancel();

            if (response.status >= 400 && response.status < 500) {
                throw new HttpError(
                    response.status,
                    "Java rejected the request",
                );
            }

            throw new HttpError(502, "Java returned an unexpected response");
        }

        return await response.json();
    } catch (error) {
        if (error instanceof HttpError) throw error;
        throw new HttpError(502, "Java API unavailable", { cause: error });
    }
}

export async function validateStudentImport(
    rows: StudentImportRow[],
    authorization: string,
): Promise<StudentImportError[]> {
    const url = new URL("internal/student-imports/validate", javaApi);
    const result = await requestJavaJson(url, authorization, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
        signal: AbortSignal.timeout(10000),
    });

    if (!Array.isArray(result) || !result.every(checkStudentImport)) {
        throw new HttpError(502, "Invalid student import response from Java");
    }

    return result;
}

export async function commitStudentImport(
    rows: StudentImportRow[],
    authorization: string,
): Promise<{ created: number } | { errors: StudentImportError[] }> {
    const url = new URL("internal/student-imports/commit", javaApi);
    const result = await requestJavaJson(
        url,
        authorization,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rows }),
            signal: AbortSignal.timeout(30000),
        },
        [409, 422],
    );

    if (
        Array.isArray(result) &&
        result.length > 0 &&
        result.every(checkStudentImport)
    ) {
        return { errors: result };
    }

    if (
        typeof result === "object" &&
        result !== null &&
        "created" in result &&
        result.created === rows.length
    ) {
        return { created: rows.length };
    }

    throw new HttpError(502, "Invalid student import response from Java");
}

export async function getJavaUser(authorization: string) {
    const user = await getJavaJson(
        "auth/me",
        authorization,
        new URLSearchParams(),
    );

    if (
        typeof user !== "object" ||
        user === null ||
        !("role" in user) ||
        (user.role !== "ADMIN" && user.role !== "USER")
    ) {
        throw new HttpError(403, "User access required");
    }

    if (
        !("id" in user) ||
        typeof user.id !== "number" ||
        !Number.isSafeInteger(user.id) ||
        user.id <= 0
    ) {
        throw new HttpError(502, "Invalid user ID from Java");
    }

    return { id: user.id, role: user.role };
}

export async function getJavaAdminId(authorization: string): Promise<number> {
    const user = await getJavaUser(authorization);
    if (user.role !== "ADMIN") throw new HttpError(403, "Admin access required");
    return user.id;
}

export async function getStudentExportPage(
    after: string,
    authorization: string,
    signal?: AbortSignal,
): Promise<{ students: unknown[]; nextAfter: string | null }> {
    const url = new URL("internal/student-exports", javaApi);
    url.search = new URLSearchParams({ after, limit: "1000" }).toString();

    const timeout = AbortSignal.timeout(10000);
    const result = await requestJavaJson(url, authorization, {
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });

    if (
        typeof result !== "object" ||
        result === null ||
        !("students" in result) ||
        !Array.isArray(result.students) ||
        !("nextAfter" in result)
    ) {
        throw new HttpError(502, "Invalid student export page from Java");
    }

    const { students, nextAfter } = result;

    if (
        nextAfter !== null &&
        (typeof nextAfter !== "string" ||
            !/^[1-9]\d*$/.test(nextAfter) ||
            BigInt(nextAfter) <= BigInt(after) ||
            students.length === 0)
    ) {
        throw new HttpError(502, "Invalid student export cursor from Java");
    }

    return { students, nextAfter };
}
