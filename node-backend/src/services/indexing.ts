import { readFile } from "node:fs/promises";
import { getEmbeddings } from "../clients/llama.js";
import {
    createThreadCollection,
    publishThreadCollection,
    saveThreads,
} from "../clients/qdrant.js";
import type { IndexingProgress, IndexingSource } from "../types/Indexing.js";
import type { TelegramThread } from "../types/TelegramHistory.js";
import { isTelegramThread } from "../validation/telegram.js";
import { prepareTelegramThreads } from "./telegram.js";

const batchSize = 32;
const defaultFile = process.env.TELEGRAM_THREADS_PATH ??
    new URL("../../../data/telegram-threads.json", import.meta.url);

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error("Некорректный JSON-файл Telegram");
    }
}

export async function readThreads(
    source: IndexingSource,
): Promise<TelegramThread[]> {
    if (source.type === "upload") {
        const json = parseJson(source.data.toString("utf8"));
        return prepareTelegramThreads(json);
    }

    const threads = parseJson(await readFile(defaultFile, "utf8"));
    if (!Array.isArray(threads) || !threads.every(isTelegramThread)) {
        throw new Error("Некорректный файл подготовленных веток Telegram");
    }
    const ids = new Set(threads.map((thread) => thread.rootId));
    if (ids.size !== threads.length) {
        throw new Error("Повторяющийся идентификатор ветки Telegram");
    }
    return threads;
}

export async function indexThreads(
    source: IndexingSource,
    onProgress: (progress: IndexingProgress) => void,
    signal?: AbortSignal,
): Promise<number> {
    signal?.throwIfAborted();
    onProgress({ stage: "reading", processed: 0, total: 0 });
    const threads = await readThreads(source);
    const total = threads.length;
    if (total === 0) throw new Error("Нет сообщений для индексации");

    signal?.throwIfAborted();
    const collection = await createThreadCollection(threads);
    let processed = 0;

    while (processed < total) {
        signal?.throwIfAborted();
        const batch = threads.slice(processed, processed + batchSize);
        onProgress({ stage: "embedding", processed, total });
        const texts = batch.map((thread) => thread.text);
        const embeddings = await getEmbeddings(texts, signal);

        signal?.throwIfAborted();
        onProgress({ stage: "saving", processed, total });
        await saveThreads(collection, batch, embeddings);
        processed += batch.length;
    }

    signal?.throwIfAborted();
    onProgress({ stage: "finalizing", processed, total });
    signal?.throwIfAborted();
    await publishThreadCollection(collection.name, total);
    return processed;
}
