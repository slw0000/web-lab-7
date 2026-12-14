import { getEmbedding, rerank } from "../clients/llama.js";
import { searchThreads } from "../clients/qdrant.js";
import type { TelegramSearchResult } from "../types/TelegramHistory.js";

const candidateLimit = 100;
const topK = 10;

export async function searchTelegram(
    question: string,
    signal?: AbortSignal,
): Promise<TelegramSearchResult[]> {
    const vector = await getEmbedding(question, signal);
    signal?.throwIfAborted();
    const candidates = await searchThreads(question, vector, candidateLimit);
    signal?.throwIfAborted();

    const documents = candidates.map((thread) => thread.text);
    const indices = await rerank(question, documents, topK, signal);
    return indices.map((index) => candidates[index]);
}
