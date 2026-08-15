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

/** Clears the in-memory model list cache (for tests). */
export function clearGeminiModelListCache(): void {
  modelListCache = null;
}
