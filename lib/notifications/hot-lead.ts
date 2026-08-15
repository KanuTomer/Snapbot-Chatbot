import { createAdminClient } from "@/lib/supabase/admin";
import type { TelegramNotifyThreshold } from "@/types";
import type { Json } from "@/types/database";
import type { LeadScoreResult } from "@/lib/qualification/schema";
import { isHotLeadNotificationsEnabled } from "@/lib/notifications/feature-flag";
import {
  escapeTelegramHtml,
  sendTelegramMessage,
} from "@/lib/notifications/telegram";

export type LeadCategory = LeadScoreResult["leadCategory"];

const CATEGORY_RANK: Record<LeadCategory, number> = {
  Cold: 0,
  Warm: 1,
  Hot: 2,
  "Very Hot": 3,
};

const THRESHOLD_RANK: Record<TelegramNotifyThreshold, number> = {
  warm: 1,
  hot: 2,
  very_hot: 3,
};

/** Whether a lead category clears the org's configured notify threshold. */
export function shouldNotify(
  leadCategory: string,
  threshold: TelegramNotifyThreshold
): boolean {
  const categoryRank = CATEGORY_RANK[leadCategory as LeadCategory] ?? 0;
  if (categoryRank === 0) return false;
  return categoryRank >= THRESHOLD_RANK[threshold];
}

export type HotLeadAlertPayload = {
  organizationId: string;
  organizationName: string;
  visitorId: string;
  leadCategory: LeadCategory;
  score: number;
  confidence: number;
  reason: string | null;
  requirementSummary: string | null;
  profile: {
    name: string | null;
    email: string | null;
    phone: string | null;
    company: string | null;
  };
  dashboardUrl: string;
};

export async function sendHotLeadAlert(
  chatId: string,
  payload: HotLeadAlertPayload
) {
  const lines = [
    `\u{1F525} <b>${escapeTelegramHtml(payload.leadCategory)} lead — ${escapeTelegramHtml(payload.organizationName)}</b>`,
    `Score: ${payload.score}/100 (confidence ${Math.round(payload.confidence * 100)}%)`,
    payload.profile.name ? `Name: ${escapeTelegramHtml(payload.profile.name)}` : null,
    payload.profile.company
      ? `Company: ${escapeTelegramHtml(payload.profile.company)}`
      : null,
    payload.profile.email ? `Email: ${escapeTelegramHtml(payload.profile.email)}` : null,
    payload.profile.phone ? `Phone: ${escapeTelegramHtml(payload.profile.phone)}` : null,
    payload.reason ? `Why: ${escapeTelegramHtml(payload.reason)}` : null,
    payload.requirementSummary
      ? `Requirement: ${escapeTelegramHtml(payload.requirementSummary)}`
      : null,
    `<a href="${payload.dashboardUrl}">View visitor in dashboard</a>`,
  ].filter((line): line is string => Boolean(line));

  return sendTelegramMessage(chatId, lines.join("\n"));
}

export type ClaimNotifyThenSendInput = {
  organizationId: string;
  visitorId: string;
  leadCategory: LeadCategory;
  /** last_notified_category value read alongside the score being persisted. */
  previousNotifiedCategory: string | null;
  score: number;
  confidence: number;
  reason: string | null;
};

export type ClaimNotifyThenSendResult =
  | { notified: false; skippedReason: "disabled" | "not_configured" | "not_qualifying" | "already_notified" | "lost_claim" }
  | { notified: true; delivered: boolean; error?: string };

/**
 * Claim-then-send: atomically claims the notification slot by updating
 * `lead_score_results.last_notified_category` ONLY if it still matches the
 * value we last observed (optimistic concurrency), and ONLY then sends the
 * Telegram alert + writes the audit log. We never send first and update
 * after — a failed/duplicate claim always short-circuits before any
 * message is dispatched.
 */
export async function claimNotifyThenSend(
  input: ClaimNotifyThenSendInput
): Promise<ClaimNotifyThenSendResult> {
  if (!isHotLeadNotificationsEnabled()) {
    return { notified: false, skippedReason: "disabled" };
  }

  const admin = createAdminClient();

  const { data: integration } = await admin
    .from("telegram_integrations")
    .select("chat_id, notify_threshold, is_active")
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (!integration?.is_active || !integration.chat_id) {
    return { notified: false, skippedReason: "not_configured" };
  }

  if (
    !shouldNotify(
      input.leadCategory,
      integration.notify_threshold as TelegramNotifyThreshold
    )
  ) {
    return { notified: false, skippedReason: "not_qualifying" };
  }

  if (input.previousNotifiedCategory === input.leadCategory) {
    return { notified: false, skippedReason: "already_notified" };
  }

  const nowIso = new Date().toISOString();
  let claimQuery = admin
    .from("lead_score_results")
    .update({ last_notified_category: input.leadCategory, last_notified_at: nowIso })
    .eq("organization_id", input.organizationId)
    .eq("visitor_id", input.visitorId);

  claimQuery =
    input.previousNotifiedCategory === null
      ? claimQuery.is("last_notified_category", null)
      : claimQuery.eq("last_notified_category", input.previousNotifiedCategory);

  const { data: claimedRows, error: claimError } = await claimQuery.select("id");

  if (claimError || !claimedRows || claimedRows.length !== 1) {
    return { notified: false, skippedReason: "lost_claim" };
  }

  const [{ data: org }, { data: profile }, { data: latestTurn }] = await Promise.all([
    admin
      .from("organizations")
      .select("name")
      .eq("id", input.organizationId)
      .maybeSingle(),
    admin
      .from("visitor_profiles")
      .select("name, email, phone, company")
      .eq("organization_id", input.organizationId)
      .eq("visitor_id", input.visitorId)
      .maybeSingle(),
    admin
      .from("qualification_turns")
      .select("summary")
      .eq("organization_id", input.organizationId)
      .eq("visitor_id", input.visitorId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const payload: HotLeadAlertPayload = {
    organizationId: input.organizationId,
    organizationName: org?.name ?? "Your organization",
    visitorId: input.visitorId,
    leadCategory: input.leadCategory,
    score: input.score,
    confidence: input.confidence,
    reason: input.reason,
    requirementSummary: latestTurn?.summary ?? null,
    profile: {
      name: profile?.name ?? null,
      email: profile?.email ?? null,
      phone: profile?.phone ?? null,
      company: profile?.company ?? null,
    },
    dashboardUrl: `${appUrl}/organizations/${input.organizationId}/visitors/${input.visitorId}`,
  };

  const result = await sendHotLeadAlert(integration.chat_id, payload);

  await admin.from("notification_logs").insert({
    organization_id: input.organizationId,
    channel: "telegram",
    status: result.ok ? "sent" : "failed",
    error: result.ok ? null : result.error,
    payload: payload as unknown as Json,
  });

  return result.ok
    ? { notified: true, delivered: true }
    : { notified: true, delivered: false, error: result.error };
}
