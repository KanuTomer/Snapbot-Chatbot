import { isVertexCredential } from "@/lib/gemini/genai-client";
import {
  listGeminiGenerativeModels,
  listVertexGenerativeModels,
  type GeminiModelOption,
} from "@/lib/gemini/list-models";
import { getPlatformGeminiKey } from "@/lib/providers/platform-key";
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
  return !NON_CHAT_MODEL.test(id);
}

/** Models the platform Gemini key can use, for the default-model picker. */
export async function loadModelOptions(): Promise<{
  models: GeminiModelOption[];
  modelsError?: string;
}> {
  const platformKey = await getPlatformGeminiKey();
  if (!platformKey) {
    return {
      models: [],
      modelsError: "No active Gemini key. Add one under Providers first.",
    };
  }
  try {
    const models = isVertexCredential(platformKey)
      ? await listVertexGenerativeModels(platformKey)
      : await listGeminiGenerativeModels(platformKey);
    return { models };
  } catch (error) {
    return {
      models: [],
      modelsError: error instanceof Error ? error.message : "Failed to load Gemini models",
    };
  }
}

/** How platform chat reaches Gemini: a Vertex AI service account or a Gemini API key. */
export async function loadGeminiConnection(): Promise<"vertex" | "api_key" | null> {
  const key = await getPlatformGeminiKey();
  if (!key) return null;
  return isVertexCredential(key) ? "vertex" : "api_key";
}
