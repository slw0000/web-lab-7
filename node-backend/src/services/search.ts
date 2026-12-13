import { getEmbedding } from "../clients/ollama.js";
import { searchThreads } from "../clients/qdrant.js";
import type { TelegramSearchResult } from "../types/TelegramHistory.js";

const topK = 5;

export async function searchTelegram(
    question: string,
    signal?: AbortSignal,
): Promise<TelegramSearchResult[]> {
    const vector = await getEmbedding(question, signal);
    signal?.throwIfAborted();
    return searchThreads(vector, topK);
}
