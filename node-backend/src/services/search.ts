import { getEmbedding, rerank } from "../clients/llama.js";
import { searchThreads } from "../clients/qdrant.js";
import type { SearchMetrics } from "../types/RagAnswer.js";
import type { TelegramThread } from "../types/TelegramHistory.js";

const candidateLimit = 100;
const topK = 10;

export async function searchTelegram(
    question: string,
    metrics: SearchMetrics,
    signal?: AbortSignal,
): Promise<TelegramThread[]> {
    const started = performance.now();
    const vector = await getEmbedding(question, signal);
    const embedded = performance.now();
    metrics.embeddingMs = Math.round(embedded - started);
    signal?.throwIfAborted();
    const candidates = await searchThreads(question, vector, candidateLimit);
    const retrieved = performance.now();
    metrics.hybridMs = Math.round(retrieved - embedded);
    metrics.candidates = candidates.length;
    signal?.throwIfAborted();

    const documents = candidates.map((thread) => thread.text);
    const indices = await rerank(question, documents, topK, signal);
    metrics.rerankingMs = Math.round(performance.now() - retrieved);
    metrics.selected = indices.length;
    return indices.map((index) => candidates[index]);
}
