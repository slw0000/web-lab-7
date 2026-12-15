import { locks } from "node:worker_threads";
import { randomUUID } from "node:crypto";
import {
    QdrantClient,
    QdrantClientTimeoutError,
    type Schemas,
} from "@qdrant/js-client-rest";
import { HttpError } from "../errors/HttpError.js";
import type { TelegramSearchResult, TelegramThread } from "../types/TelegramHistory.js";
import { isTelegramThread } from "../validation/telegram.js";
import { embeddingSize } from "./llama.js";

type ThreadCollection = {
    name: string;
    avgLength: number;
    bm25B: number;
};

const bm25B = 0.25;
const rrfK = 60;
const alias = process.env.QDRANT_ALIAS ?? "telegram_threads";
const client = new QdrantClient({
    url: process.env.QDRANT_URL ?? "http://localhost:6333",
    timeout: 30000,
});

async function request<T>(operation: Promise<T>): Promise<T> {
    try {
        return await operation;
    } catch (error) {
        if (error instanceof QdrantClientTimeoutError) {
            throw new HttpError(504, "Qdrant request timed out", { cause: error });
        }
        throw new HttpError(502, "Qdrant request failed", { cause: error });
    }
}

async function getActiveCollection(): Promise<string | null> {
    const { aliases } = await request(client.getAliases());
    const active = aliases.find((item) => item.alias_name === alias);
    return active?.collection_name ?? null;
}

function isThreadCollection(name: string): boolean {
    const prefix = alias + "_";
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    return name.startsWith(prefix) && uuid.test(name.slice(prefix.length));
}

async function deleteCollection(name: string): Promise<void> {
    const deleted = await request(client.deleteCollection(name));
    if (!deleted) throw new HttpError(502, "Не удалось удалить индекс");
}

async function removeUnused(name: string): Promise<void> {
    if (!isThreadCollection(name)) return;
    try {
        const { aliases } = await request(client.getCollectionAliases(name));
        if (aliases.length === 0) await deleteCollection(name);
    } catch (error) {
        // Новый индекс уже опубликован. Повторим очистку при следующем запуске.
        console.warn("Could not remove unused collection", name, error);
    }
}

export async function cleanupThreadCollections(): Promise<void> {
    const { collections } = await request(client.getCollections());
    for (const { name } of collections) {
        await removeUnused(name);
    }
}

export async function clearIndex(): Promise<void> {
    await locks.request(alias, async () => {
        const active = await getActiveCollection();
        if (!active) return;
        const { aliases } = await request(client.getCollectionAliases(active));
        if (!isThreadCollection(active) || aliases.length !== 1 || aliases[0].alias_name !== alias) {
            throw new HttpError(409, "Нельзя удалить стороннюю или общую коллекцию");
        }
        await deleteCollection(active);
    });
}

// Поиски могут идти параллельно. Удаление ждёт, пока Qdrant вернёт результаты.
export function getActiveIndex() {
    return locks.request(alias, { mode: "shared" }, readActiveIndex);
}

async function readActiveIndex(): Promise<ThreadCollection | null> {
    const name = await getActiveCollection();
    if (!name) return null;

    const { config } = await request(client.getCollection(name));
    const avgLength = config.metadata?.avgLength;
    if (typeof avgLength !== "number" || avgLength <= 0) return null;
    // Старые коллекции построены со стандартным b = 0,75.
    const b = config.metadata?.bm25B ?? 0.75;
    if (typeof b !== "number" || b < 0 || b > 1) return null;
    return { name, avgLength, bm25B: b };
}

function bm25(text: string, collection: ThreadCollection) {
    return {
        text,
        model: "qdrant/bm25",
        options: { language: "russian", avg_len: collection.avgLength, b: collection.bm25B },
    };
}

export async function createThreadCollection(threads: readonly TelegramThread[]): Promise<ThreadCollection> {
    const words = threads.reduce((sum, thread) => {
        return sum + (thread.text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0);
    }, 0);
    const avgLength = words / threads.length || 1;
    const name = `${alias}_${randomUUID()}`;
    const created = await request(client.createCollection(name, {
        vectors: { dense: { size: embeddingSize, distance: "Cosine" } },
        sparse_vectors: { words: { modifier: "idf" } },
        metadata: { avgLength, bm25B },
    }));
    if (!created) throw new HttpError(502, "Could not create collection");
    return { name, avgLength, bm25B };
}

export async function saveThreads(
    collection: ThreadCollection,
    threads: readonly TelegramThread[],
    embeddings: readonly number[][],
): Promise<void> {
    if (threads.length !== embeddings.length) {
        throw new Error("Each thread requires one embedding");
    }
    if (threads.length === 0) return;

    const points = threads.map(({ rootId, text, sources }, index) => ({
        id: rootId,
        vector: {
            dense: embeddings[index],
            words: bm25(text, collection),
        },
        payload: { text, sources },
    }));

    const result = await request(client.upsert(collection.name, { points, wait: true }));
    if (result.status !== "completed") {
        throw new HttpError(502, "Qdrant did not finish writing threads");
    }
}

export async function publishThreadCollection(
    collection: string,
    expectedCount: number,
): Promise<void> {
    const { count } = await request(client.count(collection, { exact: true }));
    if (count === 0 || count !== expectedCount) {
        throw new Error("Cannot publish an empty or incomplete index");
    }

    await locks.request(alias, () => switchCollection(collection));
}

async function switchCollection(collection: string): Promise<void> {
    const active = await getActiveCollection();
    if (active === collection) return;

    const actions: Schemas["ChangeAliasesOperation"]["actions"] = [];
    if (active !== null) {
        actions.push({ delete_alias: { alias_name: alias } });
    }
    actions.push({
        create_alias: { alias_name: alias, collection_name: collection },
    });

    const updated = await request(client.updateCollectionAliases({ actions }));
    if (!updated) throw new HttpError(502, "Could not publish index");
    if (active) await removeUnused(active);
}

export function searchThreads(question: string, vector: number[], limit: number) {
    return locks.request(alias, { mode: "shared" }, () => queryThreads(question, vector, limit));
}

async function queryThreads(
    question: string,
    vector: number[],
    limit: number,
): Promise<TelegramSearchResult[]> {
    const collection = await readActiveIndex();
    if (!collection) throw new HttpError(503, "Требуется индексация чата");

    // Читаем обе выдачи из одной версии индекса, даже если alias переключится.
    const { points } = await request(client.query(collection.name, {
        prefetch: [
            { using: "dense", query: vector, limit },
            { using: "words", query: bm25(question, collection), limit },
        ],
        // Qdrant считает позиции с нуля. Первое место должно дать 1 / (k + 1).
        query: { rrf: { k: rrfK + 1 } },
        limit,
        with_payload: true,
        with_vector: false,
    }));

    return points.map(({ id, score, payload }) => {
        const thread = { rootId: id, text: payload?.text, sources: payload?.sources };
        if (!isTelegramThread(thread)) throw new HttpError(502, "Invalid thread from Qdrant");
        return { ...thread, score };
    });
}
