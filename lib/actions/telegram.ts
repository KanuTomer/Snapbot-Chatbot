"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";

import { getOrgAccess } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getTelegramBotUsername } from "@/lib/notifications/telegram";
import type { ActionResult, OrganizationRole } from "@/types";
import type { TelegramNotifyThreshold } from "@/types";

const CONNECT_TOKEN_TTL_MS = 15 * 60 * 1000;
const NOTIFY_THRESHOLDS: TelegramNotifyThreshold[] = ["warm", "hot", "very_hot"];

export type TelegramIntegrationStatus = {
  isActive: boolean;
  notifyThreshold: TelegramNotifyThreshold;
  botUsername: string | null;
  pendingConnectUrl: string | null;
  pendingConnectExpiresAt: string | null;
};

async function requireOrgAdmin(
  orgId: string
): Promise<{ userId: string; role: OrganizationRole } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const access = await getOrgAccess(orgId);
  if (!access) return null;

  return { userId: user.id, role: access.role };
}

/**
 * Integration status, including the pending connect link whose token can bind
 * a Telegram chat, so it is only returned to org owners and admins.
 */
export async function getTelegramIntegrationStatus(
  orgId: string
): Promise<TelegramIntegrationStatus> {
  if (!(await requireOrgAdmin(orgId))) {
    return {
      isActive: false,
      notifyThreshold: "hot",
      botUsername: null,
      pendingConnectUrl: null,
      pendingConnectExpiresAt: null,
    };
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("telegram_integrations")
    .select("is_active, notify_threshold, connect_token, connect_token_expires_at")
    .eq("organization_id", orgId)
    .maybeSingle();

  const botUsername = getTelegramBotUsername();
  const tokenValid =
    Boolean(data?.connect_token) &&
    Boolean(data?.connect_token_expires_at) &&
    new Date(data!.connect_token_expires_at!).getTime() > Date.now();

  return {
    isActive: data?.is_active ?? false,
    notifyThreshold: (data?.notify_threshold ?? "hot") as TelegramNotifyThreshold,
    botUsername,
    pendingConnectUrl:
      tokenValid && botUsername
        ? `https://t.me/${botUsername}?start=${data!.connect_token}`
        : null,
    pendingConnectExpiresAt: tokenValid ? data!.connect_token_expires_at : null,
  };
}

export async function createTelegramConnectTokenAction(
  orgId: string
): Promise<ActionResult<{ connectUrl: string; expiresAt: string }>> {
  const access = await requireOrgAdmin(orgId);
  if (!access) {
    return {
      success: false,
      error: "You do not have permission to manage integrations",
    };
  }

  const botUsername = getTelegramBotUsername();
  if (!botUsername) {
    return { success: false, error: "TELEGRAM_BOT_USERNAME is not configured" };
  }

  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + CONNECT_TOKEN_TTL_MS).toISOString();

  const admin = createAdminClient();
  const { error } = await admin.from("telegram_integrations").upsert(
    {
      organization_id: orgId,
      connect_token: token,
      connect_token_expires_at: expiresAt,
    },
    { onConflict: "organization_id" }
  );

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/settings/integrations`);

  return {
    success: true,
    data: { connectUrl: `https://t.me/${botUsername}?start=${token}`, expiresAt },
  };
}

export async function updateTelegramThresholdAction(
  orgId: string,
  formData: FormData
): Promise<ActionResult> {
  const access = await requireOrgAdmin(orgId);
  if (!access) {
    return {
      success: false,
      error: "You do not have permission to manage integrations",
    };
  }

  const threshold = formData.get("notify_threshold");
  if (
    typeof threshold !== "string" ||
    !NOTIFY_THRESHOLDS.includes(threshold as TelegramNotifyThreshold)
  ) {
    return { success: false, error: "Invalid notification threshold" };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("telegram_integrations").upsert(
    { organization_id: orgId, notify_threshold: threshold as TelegramNotifyThreshold },
    { onConflict: "organization_id" }
  );

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/settings/integrations`);
  return { success: true, data: undefined };
}

export async function disconnectTelegramAction(orgId: string): Promise<ActionResult> {
  const access = await requireOrgAdmin(orgId);
  if (!access) {
    return {
      success: false,
      error: "You do not have permission to manage integrations",
    };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("telegram_integrations")
    .update({
      is_active: false,
      chat_id: null,
      connect_token: null,
      connect_token_expires_at: null,
    })
    .eq("organization_id", orgId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/settings/integrations`);
  return { success: true, data: undefined };
}
