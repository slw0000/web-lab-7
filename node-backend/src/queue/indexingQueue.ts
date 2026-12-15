import { randomUUID } from "node:crypto";
import { setImmediate } from "node:timers/promises";
import { concatMap, Subject } from "rxjs";
import { HttpError } from "../errors/HttpError.js";
import { indexThreads } from "../services/indexing.js";
import type {
    IndexingJob,
    IndexingSource,
    PublishIndexUpdate,
} from "../types/Indexing.js";

type IndexingTask = {
    ownerId: number;
    job: IndexingJob;
    source: IndexingSource;
    publish: PublishIndexUpdate;
};

const queue = new Subject<IndexingTask>();
let pendingJobs = 0;
const jobs = new Map<string, { ownerId: number; job: IndexingJob }>();
const jobTtl = 30 * 60 * 1000;
const maxJobs = 2;

export function hasIndexingJobs(): boolean {
    return pendingJobs > 0;
}

export function checkIndexCapacity(receiving = 0): void {
    if (pendingJobs + receiving >= maxJobs) {
        throw new HttpError(429, "Очередь индексации заполнена");
    }
}

export function getIndexJob(jobId: string, ownerId: number): IndexingJob {
    const entry = jobs.get(jobId);
    if (!entry || entry.ownerId !== ownerId) {
        throw new HttpError(404, "Задание индексации не найдено");
    }
    return entry.job;
}

function updateJob(
    ownerId: number,
    job: IndexingJob,
    publish: PublishIndexUpdate,
) {
    jobs.set(job.jobId, { ownerId, job });
    try {
        publish(ownerId, job);
    } catch (error) {
        console.warn("Could not publish indexing progress", job.jobId, error);
    }
}

function expireJob(jobId: string): void {
    setTimeout(() => jobs.delete(jobId), jobTtl).unref();
}

function indexingError(job: IndexingJob, error: unknown): string {
    if (job.stage === "reading") {
        if (
            error instanceof Error &&
            error.constructor === Error &&
            !("code" in error)
        ) {
            return error.message;
        }
        return "Не удалось прочитать данные Telegram";
    }
    if (job.stage === "embedding") return "Не удалось получить эмбеддинги";
    return "Не удалось сохранить или опубликовать индекс";
}

async function runIndexing({
    ownerId,
    job,
    source,
    publish,
}: IndexingTask): Promise<void> {
    try {
        await setImmediate();
        const total = await indexThreads(source, (progress) => {
            updateJob(
                ownerId,
                { ...job, ...progress, status: "running" },
                publish,
            );
        });
        updateJob(
            ownerId,
            {
                ...job,
                status: "completed",
                processed: total,
                total,
            },
            publish,
        );
    } catch (error) {
        const last = getIndexJob(job.jobId, ownerId);
        console.error("Indexing failed", job.jobId, last.stage, error);
        updateJob(
            ownerId,
            {
                ...last,
                status: "failed",
                error: indexingError(last, error),
            },
            publish,
        );
    } finally {
        pendingJobs--;
        expireJob(job.jobId);
    }
}

queue.pipe(concatMap(runIndexing)).subscribe();

export function enqueueIndexing(
    ownerId: number,
    source: IndexingSource,
    publish: PublishIndexUpdate,
): IndexingJob {
    checkIndexCapacity();
    const job: IndexingJob = {
        jobId: randomUUID(),
        status: "queued",
        stage: null,
        processed: 0,
        total: 0,
        error: null,
    };
    pendingJobs++;
    updateJob(ownerId, job, publish);
    queue.next({ ownerId, job, source, publish });
    return job;
}
