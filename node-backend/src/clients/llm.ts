import { HttpError } from "../errors/HttpError.js";
import type { RagAnswer } from "../types/RagAnswer.js";
import { isRagAnswer } from "../validation/rag.js";

const url = "https://api.groq.com/openai/v1/chat/completions";
const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";

const answerSchema = {
    type: "object",
    properties: {
        status: { type: "string", enum: ["complete", "partial", "not_found"] },
        answer: { type: "string" },
        sourceIds: { type: "array", items: { type: "integer" } },
    },
    required: ["status", "answer", "sourceIds"],
    additionalProperties: false,
};

function parseAnswer(result: unknown): RagAnswer {
    if (
        typeof result !== "object" ||
        result === null ||
        !("choices" in result) ||
        !Array.isArray(result.choices)
    ) {
        throw new HttpError(502, "Invalid response from Groq");
    }

    const choice = result.choices[0];
    if (
        choice?.finish_reason !== "stop" ||
        typeof choice.message?.content !== "string"
    ) {
        throw new HttpError(502, "Incomplete response from Groq");
    }

    const answer: unknown = JSON.parse(choice.message.content);
    if (!isRagAnswer(answer)) {
        throw new HttpError(502, "Invalid answer from Groq");
    }
    return answer;
}

export async function getLlmAnswer(
    systemPrompt: string,
    userPrompt: string,
    signal?: AbortSignal,
): Promise<RagAnswer> {
    const key = process.env.GROQ_API_KEY?.trim();
    if (!key) throw new HttpError(503, "Groq API key is not configured");

    const timeout = AbortSignal.timeout(30000);
    try {
        const response = await fetch(url, {
            method: "POST",
            redirect: "error",
            headers: {
                Authorization: `Bearer ${key}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                model,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt },
                ],
                reasoning_effort: "low",
                max_completion_tokens: 1024,
                response_format: {
                    type: "json_schema",
                    json_schema: {
                        name: "rag_answer",
                        strict: true,
                        schema: answerSchema,
                    },
                },
            }),
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });

        if (!response.ok) {
            await response.body?.cancel();
            if (response.status === 429) {
                throw new HttpError(429, "Groq rate limit exceeded");
            }
            throw new HttpError(502, `Groq returned HTTP ${response.status}`);
        }

        return parseAnswer(await response.json());
    } catch (error) {
        if (error instanceof HttpError) throw error;
        signal?.throwIfAborted();
        if (timeout.aborted) throw new HttpError(504, "Groq request timed out");
        if (error instanceof SyntaxError)
            throw new HttpError(502, "Invalid JSON from Groq");
        throw new HttpError(502, "Groq API unavailable");
    }
}
