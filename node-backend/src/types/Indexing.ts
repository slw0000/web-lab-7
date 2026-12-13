export type IndexingSource =
    | { type: "default" }
    | { type: "upload"; data: Buffer };

export type IndexingStage = "reading" | "embedding" | "saving" | "finalizing";

export type IndexingProgress = {
    stage: IndexingStage;
    processed: number;
    total: number;
};

export type IndexingStatus = "queued" | "running" | "completed" | "failed";

export type IndexingJob = {
    jobId: string;
    status: IndexingStatus;
    stage: IndexingStage | null;
    processed: number;
    total: number;
    error: string | null;
};

export type PublishIndexUpdate = (adminId: number, job: IndexingJob) => void;
