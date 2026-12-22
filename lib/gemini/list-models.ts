import { createHash } from "node:crypto";

import { createGenAIClient } from "@/lib/gemini/genai-client";
import { FALLBACK_MODEL } from "@/lib/system/default-ai-model";

export type GeminiModelOption = {
  id: string;
  displayName: string;
};

const GEMINI_MODELS_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";
const CACHE_TTL_MS = 5 * 60 * 1000;

type GeminiModelsApiModel = {
  name: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
};

type GeminiModelsApiResponse = {
  models?: GeminiModelsApiModel[];
};

type ModelListCache = {
  key: string;
  models: GeminiModelOption[];
  expires: number;
};

let modelListCache: ModelListCache | null = null;

export function normalizeGeminiModelId(name: string): string {
  return name.replace(/^models\//, "");
}

export function parseGeminiModelsResponse(
  data: GeminiModelsApiResponse
): GeminiModelOption[] {
  return (data.models ?? [])
    .filter((model) =>
      model.supportedGenerationMethods?.includes("generateContent")
    )
    .map((model) => ({
      id: normalizeGeminiModelId(model.name),
      displayName: model.displayName ?? normalizeGeminiModelId(model.name),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function listGeminiGenerativeModels(
  apiKey: string
): Promise<GeminiModelOption[]> {
  if (
    modelListCache &&
    modelListCache.key === apiKey &&
    Date.now() < modelListCache.expires
  ) {
    return modelListCache.models;
  }

  const url = `${GEMINI_MODELS_URL}?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Failed to list Gemini models (${response.status})${body ? `: ${body.slice(0, 200)}` : ""}`
    );
  }

  const data = (await response.json()) as GeminiModelsApiResponse;
  const models = parseGeminiModelsResponse(data);

  modelListCache = {
    key: apiKey,
    models,
    expires: Date.now() + CACHE_TTL_MS,
  };

  return models;
}

/**
 * Models offered when Vertex's publisher-model listing is unavailable. The
 * Vertex catalog lists only a subset of Gemini models through this API.
 */
export const VERTEX_FALLBACK_MODELS: GeminiModelOption[] = [
  { id: FALLBACK_MODEL, displayName: "Gemini 3.1 Flash-Lite" },
];

export function normalizeVertexModelId(name: string): string {
  return name.replace(/^(publishers\/google\/)?models\//, "");
}

/** Lists Gemini chat models available to a Vertex AI service account. */
export async function listVertexGenerativeModels(
  credential: string
): Promise<GeminiModelOption[]> {
  const cacheKey = `vertex:${createHash("sha256").update(credential).digest("hex")}`;
  if (
    modelListCache &&
    modelListCache.key === cacheKey &&
    Date.now() < modelListCache.expires
  ) {
    return modelListCache.models;
  }

  const byId = new Map<string, GeminiModelOption>(
    VERTEX_FALLBACK_MODELS.map((model) => [model.id, model])
  );

  try {
    const pager = await createGenAIClient(credential).models.list({
      config: { queryBase: true, pageSize: 100 },
    });
    for await (const model of pager) {
      if (!model.name) continue;
      const id = normalizeVertexModelId(model.name);
      if (!id.startsWith("gemini") || id.includes("embedding")) continue;
      byId.set(id, { id, displayName: model.displayName ?? id });
    }
  } catch {
    // Listing needs extra permissions; the fallback list still lets the
    // admin pick the configured model.
  }

  const models = [...byId.values()].sort((a, b) =>
    a.displayName.localeCompare(b.displayName)
  );

  modelListCache = {
    key: cacheKey,
    models,
    expires: Date.now() + CACHE_TTL_MS,
  };

  return models;
}

/** Clears the in-memory model list cache (for tests). */
export function clearGeminiModelListCache(): void {
  modelListCache = null;
}
