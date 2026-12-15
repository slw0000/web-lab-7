import { HttpError } from "../errors/HttpError.js";
import type { RagAnswer } from "../types/RagAnswer.js";
import { isMessageId } from "./telegram.js";

const maxQuestionLength = 1000;

export function isRagAnswer(value: unknown): value is RagAnswer {
    if (
        typeof value !== "object" ||
        value === null ||
        !("status" in value) ||
        !("answer" in value) ||
        typeof value.answer !== "string" ||
        !("sourceIds" in value) ||
        !Array.isArray(value.sourceIds) ||
        !value.sourceIds.every(isMessageId)
    ) {
        return false;
    }

    if (value.status === "not_found") return value.sourceIds.length === 0;
    return (
        (value.status === "complete" || value.status === "partial") &&
        value.answer.trim().length > 0 &&
        value.sourceIds.length > 0
    );
}

export function readQuestion(body: unknown): string {
    if (
        typeof body !== "object" ||
        body === null ||
        !("question" in body) ||
        typeof body.question !== "string"
    ) {
        throw new HttpError(400, "Введите вопрос");
    }
    const question = body.question.trim();
    if (!question) throw new HttpError(400, "Введите вопрос");
    if (Array.from(question).length > maxQuestionLength) {
        throw new HttpError(
            400,
            `Сократите вопрос до ${maxQuestionLength} символов`,
        );
    }
    return question;
}
