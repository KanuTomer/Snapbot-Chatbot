import { isOpenAICredential } from "@/lib/openai/client";
import { listOpenAIModels, pickDefaultOpenAIModel } from "@/lib/openai/list-models";
import { embedText } from "@/lib/gemini/embeddings";
import {
  chatThinkingConfig,
  createGenAIClient,
  isVertexCredential,
} from "@/lib/gemini/genai-client";
import { FALLBACK_MODEL } from "@/lib/system/default-ai-model";
import type { ApiProvider } from "@/types";

type ValidationDeps = {
  validateGeminiEmbedding: (key: string) => Promise<unknown>;
  validateGeminiChat: (key: string) => Promise<unknown>;
  validateOpenAIEmbedding: (key: string) => Promise<unknown>;
  validateOpenAIChat: (key: string) => Promise<unknown>;
  validateFirecrawl: (key: string) => Promise<unknown>;
};

const defaultDeps: ValidationDeps = {
  validateGeminiEmbedding: (key) =>
    embedText("SnapBot credential validation", "query", key),
  async validateGeminiChat(key) {
    const result = await createGenAIClient(key).models.generateContent({
      model: FALLBACK_MODEL,
      contents:
        "Reply with exactly the word OK. This is a credential validation request.",
      config: { thinkingConfig: chatThinkingConfig(FALLBACK_MODEL) },
    });
    if (!result.text?.trim()) throw new Error("Empty Gemini response");
  },
  validateOpenAIEmbedding: (key) =>
    embedText("SnapBot credential validation", "query", key),
  async validateOpenAIChat(key) {
    const model = pickDefaultOpenAIModel(await listOpenAIModels(key));
    if (!model) throw new Error("This key has no chat models available");
    const result = await createGenAIClient(key).models.generateContent({
      model,
      contents: "Reply with exactly the word OK. This is a credential validation request.",
    });
    if (!result.text?.trim()) throw new Error("Empty OpenAI response");
  },
  async validateFirecrawl(key) {
    const response = await fetch(
      "https://api.firecrawl.dev/v2/team/credit-usage",
      { headers: { Authorization: `Bearer ${key}` } }
    );
    if (!response.ok) {
      throw new Error(`Firecrawl validation failed (${response.status})`);
    }
  },
};

export async function validateProviderKey(
  provider: ApiProvider,
  apiKey: string,
  deps: ValidationDeps = defaultDeps
): Promise<void> {
  const key = apiKey.trim();
  if (!key) throw new Error("API key is required");

  if (provider === "openai") {
    if (!isOpenAICredential(key)) {
      throw new Error("OpenAI keys start with sk-");
    }
    await Promise.all([deps.validateOpenAIEmbedding(key), deps.validateOpenAIChat(key)]);
    return;
  }

  if (provider === "gemini") {
    if (isOpenAICredential(key)) {
      throw new Error("This is an OpenAI key. Add it under OpenAI instead");
    }
    if (key.startsWith("{") && !isVertexCredential(key)) {
      throw new Error("Not a valid Vertex AI service-account JSON");
    }
    await Promise.all([
      deps.validateGeminiEmbedding(key),
      deps.validateGeminiChat(key),
    ]);
    return;
  }

  await deps.validateFirecrawl(key);
}

export function providerValidationErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : "unknown";
  if (
    message.includes("401") ||
    message.includes("403") ||
    message.includes("api key") ||
    message.includes("permission_denied") ||
    message.includes("unauthenticated") ||
    message.includes("invalid_grant")
  ) {
    return "invalid_credentials";
  }
  if (message.includes("429") || message.includes("quota")) {
    return "quota_limited";
  }
  if (message.includes("timeout") || message.includes("fetch")) {
    return "unreachable";
  }
  return "validation_failed";
}
