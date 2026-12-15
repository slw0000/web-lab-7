import { HttpError } from "../errors/HttpError.js";

const embeddingUrl = process.env.LLAMA_EMBED_URL ?? "http://localhost:8081";
const rerankerUrl = process.env.LLAMA_RERANK_URL ?? "http://localhost:8082";
export const embeddingSize = 1024;

async function request(
    url: URL,
    body: object,
    signal?: AbortSignal,
): Promise<unknown> {
    const timeout = AbortSignal.timeout(60000);
    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        if (!response.ok) {
            await response.body?.cancel();
            throw new HttpError(
                502,
                `llama.cpp ${url.pathname} returned HTTP ${response.status}`,
            );
        }
        return await response.json();
    } catch (error) {
        if (error instanceof HttpError) throw error;
        signal?.throwIfAborted();
        if (timeout.aborted) {
            throw new HttpError(504, "llama.cpp request timed out", {
                cause: error,
            });
        }
        throw new HttpError(
            502,
            `Invalid or missing response from llama.cpp ${url.pathname}`,
            {
                cause: error,
            },
        );
    }
}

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
    const result = await request(
        new URL("/v1/embeddings", embeddingUrl),
        {
            model: "bge-m3",
            input: texts,
        },
        signal,
    );

    if (
        !result ||
        typeof result !== "object" ||
        !("data" in result) ||
        !Array.isArray(result.data) ||
        result.data.length !== texts.length
    ) {
        throw new HttpError(502, "Invalid embedding batch from llama.cpp");
    }

    const vectors: number[][] = [];
    for (const item of result.data) {
        if (
            !Number.isInteger(item?.index) ||
            item.index < 0 ||
            item.index >= texts.length ||
            vectors[item.index] !== undefined ||
            !isEmbedding(item.embedding)
        ) {
            throw new HttpError(502, "Invalid embedding from llama.cpp");
        }
        vectors[item.index] = item.embedding;
    }
    return vectors;
}

export async function getEmbedding(
    text: string,
    signal?: AbortSignal,
): Promise<number[]> {
    const [embedding] = await getEmbeddings([text], signal);
    return embedding;
}

export async function rerank(
    query: string,
    documents: string[],
    limit: number,
    signal?: AbortSignal,
): Promise<number[]> {
    if (documents.length === 0) return [];
    const count = Math.min(limit, documents.length);
    const result = await request(
        new URL("/v1/rerank", rerankerUrl),
        {
            query,
            documents,
            top_n: count,
        },
        signal,
    );

    if (
        !result ||
        typeof result !== "object" ||
        !("results" in result) ||
        !Array.isArray(result.results) ||
        result.results.length !== count
    ) {
        throw new HttpError(502, "Invalid ranking from llama.cpp");
    }

    const indices = new Set<number>();
    for (const item of result.results) {
        if (
            !Number.isInteger(item?.index) ||
            item.index < 0 ||
            item.index >= documents.length ||
            indices.has(item.index) ||
            !Number.isFinite(item.relevance_score)
        ) {
            throw new HttpError(502, "Invalid ranking entry from llama.cpp");
        }
        indices.add(item.index);
    }
    return [...indices];
}
