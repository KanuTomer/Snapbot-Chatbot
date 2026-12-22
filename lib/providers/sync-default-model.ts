import { aiProviderForKey } from "@/lib/openai/client";
import {
  isOpenAIChatModel,
  listOpenAIModels,
  pickDefaultOpenAIModel,
} from "@/lib/openai/list-models";
import { createAdminClient } from "@/lib/supabase/admin";
import { FALLBACK_MODEL, getDefaultChatModel } from "@/lib/system/default-ai-model";

/**
 * Makes sure the default chat model belongs to the provider whose key was just
 * turned on. A default that already works with the key is kept.
 */
export async function syncDefaultModel(apiKey: string): Promise<void> {
  const current = await getDefaultChatModel();
  let next: string | null;

  if (aiProviderForKey(apiKey) === "openai") {
    const models = await listOpenAIModels(apiKey);
    if (models.some((model) => model.id === current && isOpenAIChatModel(model.id))) return;
    next = pickDefaultOpenAIModel(models);
  } else {
    if (current.startsWith("gemini")) return;
    next = FALLBACK_MODEL;
  }
  if (!next) throw new Error("This key has no chat models available");

  const { error } = await createAdminClient()
    .from("system_settings")
    .upsert({ key: "default_ai_model", value: next }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
