type AnswerStatus = "complete" | "partial" | "not_found";

export type RagAnswer = {
    status: AnswerStatus;
    answer: string;
    sourceIds: number[];
};

export type AnswerSource = {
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
