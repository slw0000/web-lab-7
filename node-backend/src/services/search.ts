import { getEmbedding, rerank } from "../clients/llama.js";
import { searchThreads } from "../clients/qdrant.js";
import type { TelegramSearchResult } from "../types/TelegramHistory.js";

const candidateLimit = 100;
const topK = 10;

export async function searchTelegram(
    question: string,
    signal?: AbortSignal,
    metrics: Record<string, string | number> = {},
): Promise<TelegramSearchResult[]> {
    const started = performance.now();
    const vector = await getEmbedding(question, signal);
    const embedded = performance.now();
    metrics.Embedding = Math.round(embedded - started) + " ms";
    signal?.throwIfAborted();
    const candidates = await searchThreads(question, vector, candidateLimit);
    const retrieved = performance.now();
    metrics["Hybrid search"] = Math.round(retrieved - embedded) + " ms";
    metrics.Candidates = candidates.length;
    signal?.throwIfAborted();

    const documents = candidates.map((thread) => thread.text);
    const indices = await rerank(question, documents, topK, signal);
    metrics.Reranking = Math.round(performance.now() - retrieved) + " ms";
    metrics.Selected = indices.length;
    return indices.map((index) => candidates[index]);
}
