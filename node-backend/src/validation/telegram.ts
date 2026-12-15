import type {
    TelegramMessage,
    TelegramThread,
} from "../types/TelegramHistory.js";

export function isMessageId(value: unknown): value is number {
    return (
        typeof value === "number" && Number.isSafeInteger(value) && value > 0
    );
}

function isTelegramMessage(value: unknown): value is TelegramMessage {
    return (
        typeof value === "object" &&
        value !== null &&
        "id" in value &&
        isMessageId(value.id) &&
        "text" in value &&
        typeof value.text === "string" &&
        "date" in value &&
        typeof value.date === "string" &&
        "author" in value &&
        (typeof value.author === "string" || value.author === null) &&
        "authorId" in value &&
        (typeof value.authorId === "string" || value.authorId === null) &&
        "replyToId" in value &&
        (isMessageId(value.replyToId) || value.replyToId === null)
    );
}

export function isTelegramThread(value: unknown): value is TelegramThread {
    return (
        typeof value === "object" &&
        value !== null &&
        "rootId" in value &&
        isMessageId(value.rootId) &&
        "text" in value &&
        typeof value.text === "string" &&
        value.text.trim() !== "" &&
        "sources" in value &&
        Array.isArray(value.sources) &&
        value.sources.length > 0 &&
        value.sources.every(isTelegramMessage) &&
        value.sources.some((message) => message.id === value.rootId)
    );
}
