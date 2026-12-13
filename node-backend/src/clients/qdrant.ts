import { randomUUID } from "node:crypto";
import {
    QdrantClient,
    QdrantClientTimeoutError,
    type Schemas,
} from "@qdrant/js-client-rest";
import { HttpError } from "../errors/HttpError.js";
import type { TelegramSearchResult, TelegramThread } from "../types/TelegramHistory.js";
import { isMessageId, isTelegramMessage } from "../validation/telegram.js";
import { embeddingSize } from "./ollama.js";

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

export async function getActiveCollection(): Promise<string | null> {
    const { aliases } = await request(client.getAliases());
    const active = aliases.find((item) => item.alias_name === alias);
    return active?.collection_name ?? null;
}

export async function createThreadCollection(): Promise<string> {
    const name = `${alias}_${randomUUID()}`;
    const created = await request(client.createCollection(name, {
        vectors: { size: embeddingSize, distance: "Cosine" },
    }));
    if (!created) throw new HttpError(502, "Could not create collection");
    return name;
}

export async function saveThreads(
    collection: string,
    threads: readonly TelegramThread[],
    embeddings: readonly number[][],
): Promise<void> {
    if (threads.length !== embeddings.length) {
        throw new Error("Each thread requires one embedding");
    }
    if (threads.length === 0) return;

    const points = threads.map(({ rootId, text, sources }, index) => ({
        id: rootId,
        vector: embeddings[index],
        payload: { text, sources },
    }));

    const result = await request(client.upsert(collection, { points, wait: true }));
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
}

export async function searchThreads(
    vector: number[],
    limit = 5,
): Promise<TelegramSearchResult[]> {
    if (await getActiveCollection() === null) {
        throw new HttpError(503, "Telegram index is not ready");
    }

    const { points } = await request(client.query(alias, {
        query: vector,
        limit,
        with_payload: true,
        with_vector: false,
    }));

    return points.map(({ id, score, payload }) => {
        if (
            !isMessageId(id) ||
            typeof payload?.text !== "string" ||
            !Array.isArray(payload.sources) ||
            payload.sources.length === 0 ||
            !payload.sources.every(isTelegramMessage)
        ) {
            throw new HttpError(502, "Invalid thread from Qdrant");
        }

        return { rootId: id, score, text: payload.text, sources: payload.sources };
    });
}
