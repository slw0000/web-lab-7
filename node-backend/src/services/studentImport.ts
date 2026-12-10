import { randomUUID } from "node:crypto";
import {
    commitStudentImport,
    validateStudentImport,
} from "../clients/javaApi.js";
import { parseStudents } from "../csv/parseStudents.js";
import { HttpError } from "../errors/HttpError.js";
import type {
    StudentImportError,
    StudentImportRow,
} from "../types/StudentImport.js";

type ImportStatus =
    | "awaiting_decision"
    | "committing"
    | "completed"
    | "cancelled"
    | "commit_unknown";

interface ImportJob {
    jobId: string;
    ownerId: number;
    status: ImportStatus;
    total: number;
    rows: StudentImportRow[];
    errors: StudentImportError[];
    created: number | null;
    expiresAt: number;
}

const jobs = new Map<string, ImportJob>();
const jobTtl = 30 * 60 * 1000;
const maxJobs = 1000;

export async function startImport(
    file: Buffer,
    ownerId: number,
    authorization: string,
) {
    const { rows, errors, total } = parseStudents(file);
    const javaErrors =
        rows.length > 0 ? await validateStudentImport(rows, authorization) : [];

    removeExpiredJobs();
    if (jobs.size >= maxJobs) {
        throw new HttpError(503, "Слишком много заданий импорта");
    }

    const job: ImportJob = {
        jobId: randomUUID(),
        ownerId,
        status: "awaiting_decision",
        total,
        rows,
        errors: [...errors, ...javaErrors].sort((a, b) => a.line - b.line),
        created: null,
        expiresAt: Date.now() + jobTtl,
    };

    jobs.set(job.jobId, job);

    if (job.errors.length === 0) {
        try {
            await saveJob(job, rows, authorization);
        } catch (error) {
            jobs.delete(job.jobId);
            throw error;
        }
    }

    return snapshot(job);
}

export function getImport(jobId: string, ownerId: number) {
    return snapshot(findJob(jobId, ownerId));
}

export async function skipImportRow(
    jobId: string,
    ownerId: number,
    line: string,
    authorization: string,
) {
    const job = findJob(jobId, ownerId);
    if (
        job.status !== "awaiting_decision" ||
        String(job.errors[0]?.line) !== line
    ) {
        throw new HttpError(409, "Задание или текущая строка уже изменились");
    }

    const skippedLine = job.errors[0].line;
    const rows = job.rows.filter((row) => row.line !== skippedLine);
    const errors = job.errors.filter((error) => error.line !== skippedLine);

    if (errors.length > 0) {
        job.rows = rows;
        job.errors = errors;
    } else {
        await saveJob(job, rows, authorization);
    }

    return snapshot(job);
}

export function cancelImport(jobId: string, ownerId: number) {
    const job = findJob(jobId, ownerId);
    if (job.status !== "awaiting_decision") {
        throw new HttpError(409, "Задание уже нельзя отменить");
    }

    finishJob(job, "cancelled", 0);
    return snapshot(job);
}

async function saveJob(
    job: ImportJob,
    rows: StudentImportRow[],
    authorization: string,
) {
    if (rows.length === 0) {
        finishJob(job, "completed", 0);
        return;
    }

    job.status = "committing";

    try {
        const result = await commitStudentImport(rows, authorization);
        if ("errors" in result) {
            job.rows = rows;
            job.errors = result.errors.sort((a, b) => a.line - b.line);
            job.status = "awaiting_decision";
            return;
        }

        finishJob(job, "completed", result.created);
    } catch (error) {
        if (error instanceof HttpError && [401, 403].includes(error.status)) {
            job.status = "awaiting_decision";
            throw error;
        }

        finishJob(job, "commit_unknown", null);
    }
}

function finishJob(
    job: ImportJob,
    status: "completed" | "cancelled" | "commit_unknown",
    created: number | null,
) {
    job.status = status;
    job.created = created;
    job.rows = [];
    job.errors = [];
}

function findJob(jobId: string, ownerId: number): ImportJob {
    removeExpiredJobs();
    const job = jobs.get(jobId);
    if (!job || job.ownerId !== ownerId) {
        throw new HttpError(404, "Задание импорта не найдено");
    }

    job.expiresAt = Date.now() + jobTtl;
    return job;
}

function removeExpiredJobs() {
    const now = Date.now();
    for (const [id, job] of jobs) {
        if (job.status !== "committing" && job.expiresAt <= now) {
            jobs.delete(id);
        }
    }
}

function snapshot(job: ImportJob) {
    const line =
        job.status === "awaiting_decision" ? job.errors[0]?.line : undefined;

    return {
        jobId: job.jobId,
        status: job.status,
        total: job.total,
        created: job.created,
        currentErrors: job.errors.filter((error) => error.line === line),
    };
}

export type StudentImportSnapshot = ReturnType<typeof snapshot>;
