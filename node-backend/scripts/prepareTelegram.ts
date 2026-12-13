import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { isMessageId } from "../src/validation/telegram.ts";
import type { TelegramMessage, TelegramThread } from "../src/types/TelegramHistory.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
    if (typeof value === "string") return value.trim();
    if (!Array.isArray(value)) throw new Error("Некорректное поле text");

    return value.map((part: unknown) => {
        if (typeof part === "string") return part;
        if (isRecord(part) && typeof part.text === "string") return part.text;
        throw new Error("Некорректный фрагмент поля text");
    }).join("").trim();
}

function readMessage(value: unknown): TelegramMessage | null {
    if (!isRecord(value)) throw new Error("Некорректная запись в массиве messages");
    if (value.type !== "message") return null;

    const { id, date_unixtime, reply_to_message_id, from, from_id } = value;
    const text = readText(value.text);
    if (!text) return null;

    const replyToId = reply_to_message_id ?? null;
    if (!isMessageId(id) || (replyToId !== null && !isMessageId(replyToId))) {
        throw new Error("Некорректный идентификатор сообщения или ответа");
    }

    const date = new Date(Number(date_unixtime) * 1000);
    if (typeof date_unixtime !== "string" || !/^\d+$/.test(date_unixtime) || Number.isNaN(date.getTime())) {
        throw new Error(`Некорректная дата сообщения ${id}`);
    }

    return {
        id,
        author: typeof from === "string" ? from : null,
        authorId: typeof from_id === "string" ? from_id : null,
        date: date.toISOString(),
        replyToId,
        text,
    };
}

function findThreadRoot(
    message: TelegramMessage,
    messagesById: Map<number, TelegramMessage>,
    rootsById: Map<number, number>,
): number {
    const path = new Set<number>();
    let current = message;
    let rootId: number;

    while (true) {
        const knownRootId = rootsById.get(current.id);
        if (knownRootId !== undefined) {
            rootId = knownRootId;
            break;
        }

        if (path.has(current.id)) {
            throw new Error(`Обнаружен цикл ответов в сообщении ${current.id}`);
        }
        path.add(current.id);

        const parent = current.replyToId === null ? undefined : messagesById.get(current.replyToId);
        if (!parent) {
            rootId = current.id;
            break;
        }
        current = parent;
    }

    for (const id of path) {
        rootsById.set(id, rootId);
    }
    return rootId;
}

async function readTelegramThreads(file: URL): Promise<TelegramThread[]> {
    const json: unknown = JSON.parse(await readFile(file, "utf8"));
    if (!isRecord(json) || !Array.isArray(json.messages)) {
        throw new Error("Ожидался JSON-экспорт одного чата Telegram с массивом messages");
    }

    const messagesById = new Map<number, TelegramMessage>();
    for (const value of json.messages) {
        const message = readMessage(value);
        if (!message) continue;
        if (messagesById.has(message.id)) {
            throw new Error(`Повторяющийся идентификатор сообщения ${message.id}`);
        }
        messagesById.set(message.id, message);
    }

    const rootsById = new Map<number, number>();
    const sourcesByRoot = new Map<number, TelegramMessage[]>();
    for (const message of messagesById.values()) {
        const rootId = findThreadRoot(message, messagesById, rootsById);
        const sources = sourcesByRoot.get(rootId);
        if (sources) {
            sources.push(message);
        } else {
            sourcesByRoot.set(rootId, [message]);
        }
    }

    return Array.from(sourcesByRoot, ([rootId, sources]) => {
        sources.sort((first, second) => first.id - second.id);
        return {
            rootId,
            text: sources.map((message) => message.text).join("\n\n"),
            sources,
        };
    });
}

const input = new URL("../../data/result.json", import.meta.url);
const output = new URL("../../data/telegram-threads.json", import.meta.url);
const temporaryFile = new URL(`./telegram-threads.${process.pid}.tmp`, output);
const threads = await readTelegramThreads(input);

try {
    await writeFile(temporaryFile, JSON.stringify(threads, null, 2) + "\n", { mode: 0o600 });
    await rename(temporaryFile, output);
} finally {
    await rm(temporaryFile, { force: true });
}

const messageCount = threads.reduce((count, thread) => count + thread.sources.length, 0);
console.log(`data/telegram-threads.json: ${threads.length} фрагментов, ${messageCount} сообщений`);
