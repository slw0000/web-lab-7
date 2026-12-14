export type AnswerStatus = 'complete' | 'partial' | 'not_found';

export type AnswerSource = {
    id: number;
    author: string | null;
    date: string;
    quote: string;
};

export type AnswerResult = {
    status: AnswerStatus;
    answer: string;
    sources: AnswerSource[];
};

export type IndexingStatus = 'queued' | 'running' | 'completed' | 'failed';
export type IndexingStage = 'reading' | 'embedding' | 'saving' | 'finalizing';

export type IndexingJob = {
    jobId: string;
    status: IndexingStatus;
    stage: IndexingStage | null;
    processed: number;
    total: number;
    error: string | null;
};
