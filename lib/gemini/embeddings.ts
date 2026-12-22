import {
  estimateTokens,
  recordAiUsage,
  type AiUsageTag,
} from "@/lib/ai-usage/record";
import { isAbortError, withProviderDeadline } from "@/lib/gemini/deadline";
import {
  createGenAIClient,
  vertexEmbeddingLocation,
} from "@/lib/gemini/genai-client";
import {
  AI_KEY_REQUIRED,
  requireProvidedApiKey,
} from "@/lib/providers/require-api-key";
import { aiProviderForKey } from "@/lib/openai/client";
import { wrapProviderError } from "@/lib/providers/provider-error";

export const EMBEDDING_MODEL = "gemini-embedding-001";
/** The small model barely matches Hindi questions to English content; this one does. */
export const OPENAI_EMBEDDING_MODEL = "text-embedding-3-large";
export const EMBEDDING_DIMENSION = 768;

export type EmbeddingTask = "document" | "query";

const TASK_TYPES: Record<EmbeddingTask, string> = {
  document: "RETRIEVAL_DOCUMENT",
  query: "RETRIEVAL_QUERY",
};

function normalizeEmbedding(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  if (norm === 0) return values;
  return values.map((value) => value / norm);
}

const DEFAULT_EMBEDDING_TIMEOUT_MS = 10_000;

/** Deadline for one embedding request (GEMINI_EMBEDDING_TIMEOUT_MS, default 10 s). */
export function geminiEmbeddingTimeoutMs(): number {
  const configured = Number(process.env.GEMINI_EMBEDDING_TIMEOUT_MS);
  return Number.isInteger(configured) && configured > 0
    ? configured
    : DEFAULT_EMBEDDING_TIMEOUT_MS;
}

export async function embedText(
  text: string,
  task: EmbeddingTask = "document",
  apiKey?: string,
  options: { signal?: AbortSignal; usageTag?: AiUsageTag } = {}
): Promise<number[]> {
  const model =
    aiProviderForKey(apiKey) === "openai" ? OPENAI_EMBEDDING_MODEL : EMBEDDING_MODEL;
  try {
    const ai = createGenAIClient(
      requireProvidedApiKey(apiKey, AI_KEY_REQUIRED),
      { location: vertexEmbeddingLocation() }
    );

    const response = await withProviderDeadline(
      "embedding",
      geminiEmbeddingTimeoutMs(),
      (abortSignal) =>
        ai.models.embedContent({
          model,
          contents: text,
          config: {
            taskType: TASK_TYPES[task],
            outputDimensionality: EMBEDDING_DIMENSION,
            abortSignal,
          },
        }),
      options.signal
    );

    // Vertex reports the input token count; estimate it if missing.
    const tokenCount = response.embeddings?.[0]?.statistics?.tokenCount;
    recordAiUsage(options.usageTag, {
      model,
      inputTokens: tokenCount ?? estimateTokens(text),
      estimated: tokenCount === undefined,
    });

    const values = response.embeddings?.[0]?.values;

    if (!values || values.length !== EMBEDDING_DIMENSION) {
      throw new Error("Invalid embedding response");
    }

    return normalizeEmbedding(values);
  } catch (error) {
    // A client disconnect is not a provider failure; don't alert on it.
    if (options.signal?.aborted && isAbortError(error)) throw error;
    throw wrapProviderError(aiProviderForKey(apiKey), "embedding", error);
  }
}

export async function embedTexts(
  texts: string[],
  task: EmbeddingTask = "document",
  apiKey?: string,
  usageTag?: AiUsageTag
): Promise<number[][]> {
  const embeddings: number[][] = [];

  for (const text of texts) {
    const embedding = await embedText(text, task, apiKey, { usageTag });
    embeddings.push(embedding);
  }

  return embeddings;
}
