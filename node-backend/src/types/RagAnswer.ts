export type AnswerStatus = "complete" | "partial" | "not_found";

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

export type AnswerResult = {
    status: AnswerStatus;
    answer: string;
    sources: AnswerSource[];
};
