import { createHash } from "node:crypto";

import { openAIRequest } from "@/lib/openai/client";
import { isValidChatModelId } from "@/lib/system/default-ai-model";

export type OpenAIModelOption = {
  id: string;
  displayName: string;
  /** YYYY-MM-DD, when OpenAI has announced one. */
  shutdownDate?: string;
};

type OpenAIModel = { id: string; created?: number; shutdown_date?: string | null };

const CACHE_TTL_MS = 5 * 60 * 1000;
const DATED_SNAPSHOT = /-\d{4}-\d{2}-\d{2}$/;

let cache: { key: string; models: OpenAIModelOption[]; expires: number } | null = null;

/**
 * Text and reasoning models that work with Chat Completions. Names are matched
 * by what they exclude, so new model families show up without a code change.
 */
export function isOpenAIChatModel(id: string): boolean {
  return (
    /^(gpt-|chat-|o\d)/.test(id) &&
    !/(audio|realtime|transcribe|translate|tts|whisper|image|live|embedding|moderation|search|instruct|codex|cyber|rosalind|oss|healthcare|computer-use|deep-research)/.test(id) &&
    !/-pro(-|$)/.test(id)
  );
}

/** Newest first, without retired models or dated copies of a listed model. */
export function parseOpenAIModels(data: OpenAIModel[], today: string): OpenAIModelOption[] {
  const ids = new Set(data.map((model) => model.id));
  return data
    .filter(
      (model) =>
        isValidChatModelId(model.id) &&
        !(DATED_SNAPSHOT.test(model.id) && ids.has(model.id.replace(DATED_SNAPSHOT, ""))) &&
        !(model.shutdown_date && model.shutdown_date <= today)
    )
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.localeCompare(b.id))
    .map((model) => ({
      id: model.id,
      displayName: model.id,
      ...(model.shutdown_date ? { shutdownDate: model.shutdown_date } : {}),
    }));
}

/** The models this key can use right now, straight from OpenAI. */
export async function listOpenAIModels(apiKey: string): Promise<OpenAIModelOption[]> {
  const key = createHash("sha256").update(apiKey.trim()).digest("hex");
  if (cache && cache.key === key && Date.now() < cache.expires) return cache.models;

  const response = await openAIRequest(apiKey, "/models", { timeoutMs: 15_000 });
  const body = (await response.json()) as { data?: OpenAIModel[] };
  const models = parseOpenAIModels(body.data ?? [], new Date().toISOString().slice(0, 10));
  cache = { key, models, expires: Date.now() + CACHE_TTL_MS };
  return models;
}

/** Clears the in-memory model list (for tests). */
export function clearOpenAIModelListCache(): void {
  cache = null;
}

/**
 * The model to start with: the newest one from OpenAI's low-cost lines that
 * isn't being retired, otherwise the newest chat model.
 */
export function pickDefaultOpenAIModel(models: OpenAIModelOption[]): string | null {
  const chat = models.filter((model) => isOpenAIChatModel(model.id));
  const lasting = chat.filter((model) => !model.shutdownDate);
  return (
    lasting.find((model) => /-(luna|nano|mini)$/.test(model.id)) ??
    lasting[0] ??
    chat[0]
  )?.id ?? null;
}
