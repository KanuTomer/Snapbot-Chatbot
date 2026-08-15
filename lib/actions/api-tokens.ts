"use server";

import { revalidatePath } from "next/cache";

import { generateApiToken, hashApiToken } from "@/lib/crypto/hash-token";
import { planAllowsApiAccess } from "@/lib/billing/plan-features";
import { getSubscription } from "@/lib/billing/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createApiTokenSchema } from "@/lib/validations/api-tokens";
import type { ActionResult } from "@/types";

export type ApiTokenListItem = {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
};

export async function listApiTokensAction(): Promise<
  ActionResult<{ tokens: ApiTokenListItem[] }>
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const sub = await getSubscription(user.id);
  if (!sub || !planAllowsApiAccess(sub.plan)) {
    return { success: false, error: "Your plan does not support API access" };
  }

  const { data, error } = await supabase
    .from("user_api_tokens")
    .select("id, name, token_prefix, scopes, last_used_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return { success: false, error: error.message };
  }

  return {
    success: true,
    data: {
      tokens:
        data?.map((row) => ({
          id: row.id,
          name: row.name,
          tokenPrefix: row.token_prefix,
          scopes: row.scopes ?? [],
          lastUsedAt: row.last_used_at,
          createdAt: row.created_at,
        })) ?? [],
    },
  };
}

const MAX_TOKENS_PER_USER = 10;
const DEFAULT_TOKEN_SCOPES = ["read", "chat"] as const;

export async function createApiTokenAction(
  formData: FormData
): Promise<ActionResult<{ token: string; tokenId: string }>> {
  const parsed = createApiTokenSchema.safeParse({
    name: formData.get("name"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const sub = await getSubscription(user.id);
  if (!sub || !planAllowsApiAccess(sub.plan)) {
    return { success: false, error: "Your plan does not support API access" };
  }

  const admin = createAdminClient();

  const { count } = await admin
    .from("user_api_tokens")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  if ((count ?? 0) >= MAX_TOKENS_PER_USER) {
    return {
      success: false,
      error: `Maximum of ${MAX_TOKENS_PER_USER} API tokens allowed. Revoke an unused token first.`,
    };
  }

  const token = generateApiToken();
  const tokenHash = hashApiToken(token);
  const tokenPrefix = token.slice(0, 12);

  const { data, error } = await admin
    .from("user_api_tokens")
    .insert({
      user_id: user.id,
      name: parsed.data.name,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      scopes: [...DEFAULT_TOKEN_SCOPES],
    })
    .select("id")
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? "Failed to create token" };
  }

  revalidatePath("/settings/api-access");

  return {
    success: true,
    data: { token, tokenId: data.id },
  };
}

export async function revokeApiTokenAction(
  tokenId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const { error } = await supabase
    .from("user_api_tokens")
    .delete()
    .eq("id", tokenId)
    .eq("user_id", user.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/settings/api-access");
  return { success: true, data: undefined };
}
