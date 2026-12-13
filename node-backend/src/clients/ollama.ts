import { HttpError } from "../errors/HttpError.js";

const ollamaUrl = process.env.OLLAMA_URL ?? "http://localhost:11434";
const model = process.env.OLLAMA_EMBED_MODEL ?? "bge-m3";
export const embeddingSize = 1024;

function isEmbedding(value: unknown): value is number[] {
    return (
        Array.isArray(value) &&
        value.length === embeddingSize &&
        value.every(Number.isFinite) &&
        value.some((coordinate) => coordinate !== 0)
    );
}

export async function getEmbeddings(
    texts: readonly string[],
    signal?: AbortSignal,
): Promise<number[][]> {
    if (texts.length === 0) return [];

    const timeout = AbortSignal.timeout(60000);
    const url = new URL("/api/embed", ollamaUrl);

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model, input: texts, truncate: false }),
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });

        if (!response.ok) {
            await response.body?.cancel();
            throw new HttpError(502, `Ollama returned HTTP ${response.status}`);
        }

        const result: unknown = await response.json();
        if (
            typeof result !== "object" ||
            result === null ||
            !("embeddings" in result) ||
            !Array.isArray(result.embeddings) ||
            result.embeddings.length !== texts.length ||
            !result.embeddings.every(isEmbedding)
        ) {
            throw new HttpError(502, "Invalid embeddings from Ollama");
        }

        return result.embeddings;
    } catch (error) {
        if (error instanceof HttpError) throw error;
        signal?.throwIfAborted();
        if (timeout.aborted) {
            throw new HttpError(504, "Ollama request timed out", { cause: error });
        }
        if (error instanceof SyntaxError) {
            throw new HttpError(502, "Invalid JSON from Ollama");
        }
        throw new HttpError(502, "Ollama unavailable", { cause: error });
    }
}

export async function getEmbedding(
    text: string,
    signal?: AbortSignal,
): Promise<number[]> {
    const [embedding] = await getEmbeddings([text], signal);
    return embedding;
}
