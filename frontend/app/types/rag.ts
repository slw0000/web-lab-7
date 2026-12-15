export type AnswerStatus = 'complete' | 'partial' | 'not_found';

type AnswerSource = {
    id: number;
    author: string | null;
    date: string;
    quote: string;
};

export type SearchMetrics = {
    embeddingMs: number;
    hybridMs: number;
    rerankingMs: number;
    generationMs: number;
    totalMs: number;
    candidates: number;
    selected: number;
};

export type AnswerResult = {
    metrics: SearchMetrics;
    status: AnswerStatus;
    answer: string;
    sources: AnswerSource[];
};

type IndexingStatus = 'queued' | 'running' | 'completed' | 'failed';
export type IndexingStage = 'reading' | 'embedding' | 'saving' | 'finalizing';

export type IndexingJob = {
    jobId: string;
    status: IndexingStatus;
    stage: IndexingStage | null;
    processed: number;
    total: number;
    error: string | null;
};
