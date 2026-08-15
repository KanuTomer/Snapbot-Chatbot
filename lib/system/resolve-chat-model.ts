import { isByokGeminiPlan } from "@/lib/billing/byok";
import { getSubscription } from "@/lib/billing/usage";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  getDefaultChatModel,
  resolveChatModelId,
} from "./default-ai-model";

export async function resolveChatModelForBillingUser(
  billingUserId: string
): Promise<string> {
  const sub = await getSubscription(billingUserId);

  if (sub && isByokGeminiPlan(sub.plan)) {
    const admin = createAdminClient();
    const { data: userKey } = await admin
      .from("user_api_keys")
      .select("chat_model")
      .eq("user_id", billingUserId)
      .eq("provider", "gemini")
      .eq("active", true)
      .maybeSingle();

    if (userKey?.chat_model) {
      return resolveChatModelId(userKey.chat_model);
    }
  }

  return getDefaultChatModel();
}
