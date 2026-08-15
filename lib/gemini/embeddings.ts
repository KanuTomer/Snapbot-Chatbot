import {
  GEMINI_KEY_REQUIRED,
  requireProvidedApiKey,
} from "@/lib/providers/require-api-key";
import { wrapProviderError } from "@/lib/providers/provider-error";

export const EMBEDDING_MODEL = "gemini-embedding-001";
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

export async function embedText(
  text: string,
  task: EmbeddingTask = "document",
  apiKey?: string
): Promise<number[]> {
  try {
    const key = requireProvidedApiKey(apiKey, GEMINI_KEY_REQUIRED);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: `models/${EMBEDDING_MODEL}`,
          content: { parts: [{ text }] },
          taskType: TASK_TYPES[task],
          outputDimensionality: EMBEDDING_DIMENSION,
        }),
      }
    );

    const body = (await response.json()) as {
      embedding?: { values?: number[] };
      error?: { message?: string };
    };

    if (!response.ok || !body.embedding?.values) {
      const errorMessage =
        body.error?.message ??
        `Gemini embedding request failed (${response.status})`;
      throw new Error(errorMessage);
    }

    const values = body.embedding.values;

    if (values.length !== EMBEDDING_DIMENSION) {
      throw new Error("Invalid embedding response from Gemini");
    }

    return normalizeEmbedding(values);
  } catch (error) {
    throw wrapProviderError("gemini", "embedding", error);
  }
}

export async function embedTexts(
  texts: string[],
  task: EmbeddingTask = "document",
  apiKey?: string
): Promise<number[][]> {
  const embeddings: number[][] = [];

  for (const text of texts) {
    const embedding = await embedText(text, task, apiKey);
    embeddings.push(embedding);
  }

  return embeddings;
}
