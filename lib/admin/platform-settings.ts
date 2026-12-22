import { isVertexCredential } from "@/lib/gemini/genai-client";
import {
  listGeminiGenerativeModels,
  listVertexGenerativeModels,
} from "@/lib/gemini/list-models";
import { isOpenAICredential } from "@/lib/openai/client";
import { isOpenAIChatModel, listOpenAIModels } from "@/lib/openai/list-models";
import { getPlatformAiKey } from "@/lib/providers/platform-key";
import type { ModelOption } from "@/lib/admin/model-options";
import { FALLBACK_MODEL } from "@/lib/system/default-ai-model";
import { createAdminClient } from "@/lib/supabase/admin";

/** Platform settings as the admin forms show them. */
export async function loadPlatformSettings() {
  const { data: settings } = await createAdminClient().from("system_settings").select("*");
  const map = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]));

  return {
    maintenanceMode: map.maintenance_mode === true || map.maintenance_mode === "true",
    defaultModel: String(map.default_ai_model ?? FALLBACK_MODEL).replace(/"/g, ""),
    supportEmail: String(map.support_email ?? "").replace(/"/g, ""),
  };
}

// Models that can't answer a text chat: speech, images, transcription, live audio.
const NON_CHAT_MODEL = /(tts|image|imagen|banana|transcribe|live|audio|translate|embedding|veo|aqa)/i;

/** Whether a model id can run a text chatbot. */
export function isChatModelId(id: string): boolean {
  return id.startsWith("gemini") ? !NON_CHAT_MODEL.test(id) : isOpenAIChatModel(id);
}

/** Models the active AI key can use right now, for the default-model picker. */
export async function loadModelOptions(): Promise<{
  models: Omit<ModelOption, "chat">[];
  modelsError?: string;
}> {
  const platformKey = await getPlatformAiKey();
  if (!platformKey) {
    return {
      models: [],
      modelsError: "No active AI key. Add an OpenAI or Gemini key first.",
    };
  }
  try {
    if (isOpenAICredential(platformKey)) {
      return { models: await listOpenAIModels(platformKey) };
    }
    const models = isVertexCredential(platformKey)
      ? await listVertexGenerativeModels(platformKey)
      : await listGeminiGenerativeModels(platformKey);
    return { models };
  } catch (error) {
    return {
      models: [],
      modelsError: error instanceof Error ? error.message : "Failed to load the model list",
    };
  }
}

/** How chat reaches Gemini: a Vertex AI service account or a Gemini API key. */
export async function loadGeminiConnection(): Promise<"vertex" | "api_key" | null> {
  const key = await getPlatformAiKey();
  if (!key || isOpenAICredential(key)) return null;
  return isVertexCredential(key) ? "vertex" : "api_key";
}
