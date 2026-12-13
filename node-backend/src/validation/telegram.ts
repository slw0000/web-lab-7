import type { TelegramMessage } from "../types/TelegramHistory.js";

export function isMessageId(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function isTelegramMessage(value: unknown): value is TelegramMessage {
    return (
        typeof value === "object" &&
        value !== null &&
        "id" in value && isMessageId(value.id) &&
        "text" in value && typeof value.text === "string" &&
        "date" in value && typeof value.date === "string" &&
        "author" in value &&
        (typeof value.author === "string" || value.author === null) &&
        "authorId" in value &&
        (typeof value.authorId === "string" || value.authorId === null) &&
        "replyToId" in value &&
        (isMessageId(value.replyToId) || value.replyToId === null)
    );
}
