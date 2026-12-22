import { after } from "next/server";

import { escapeHtml, sendEmail } from "@/lib/email/send-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupportEmail } from "@/lib/system/support-email";

/**
 * Email alerts for platform events (provider keys, maintenance, the default
 * model, team changes). They go to every active staff admin and the support
 * email from Admin → Platform. Developers only get project events, and none
 * send email yet.
 */
export async function getActiveAdminEmails(): Promise<string[]> {
  const { data, error } = await createAdminClient()
    .from("staff")
    .select("email")
    .eq("role", "admin")
    .is("disabled_at", null);
  if (error) {
    console.error("[admin-alerts] Could not read the admin list:", error.message);
    return [];
  }
  return (data ?? []).map((row) => row.email);
}

/** Joins address lists, dropping blanks and case-insensitive duplicates. */
export function mergeRecipients(...lists: Array<Array<string | null | undefined>>): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const email of lists.flat()) {
    const trimmed = email?.trim();
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    merged.push(trimmed);
  }
  return merged;
}

/** Who gets admin alerts: every active admin, plus the support email. */
export async function getAlertRecipients(): Promise<string[]> {
  const [admins, support] = await Promise.all([
    getActiveAdminEmails(),
    getSupportEmail().catch(() => null),
  ]);
  return mergeRecipients(admins, [support]);
}

export type AdminAlert = {
  /** Short subject, e.g. "Maintenance mode turned on". */
  title: string;
  /** Label/value rows shown in the email. */
  details?: Array<[string, string]>;
  /** Email of the staff admin who made the change, if any. */
  actor?: string | null;
};

const IST = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function buildAdminAlertHtml(alert: AdminAlert, sentAt = new Date()): string {
  const rows = [...(alert.details ?? []), ...(alert.actor ? [["Changed by", alert.actor]] : [])]
    .map(
      ([label, value]) =>
        `<tr><td style="color:#666;padding:4px 12px 4px 0">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`
    )
    .join("");
  return `
    <div style="font-family:sans-serif;font-size:14px;color:#171717">
      <h2 style="font-size:16px;margin:0 0 12px">${escapeHtml(alert.title)}</h2>
      ${rows ? `<table cellpadding="0" style="border-collapse:collapse">${rows}</table>` : ""}
      <p style="color:#666;font-size:12px;margin-top:16px">${escapeHtml(IST.format(sentAt))} IST · SnapBot</p>
    </div>
  `;
}

/** Emails the alert recipients now. Never throws. */
export async function sendAdminAlert(alert: AdminAlert, extraRecipients: string[] = []): Promise<void> {
  try {
    const to = mergeRecipients(await getAlertRecipients(), extraRecipients);
    const result = await sendEmail({
      to,
      subject: `[SnapBot] ${alert.title}`,
      html: buildAdminAlertHtml(alert),
    });
    if (result.skipped) {
      console.warn(`[admin-alerts] Not sent (email isn't set up): ${alert.title}`);
    } else if (!result.ok) {
      console.error(`[admin-alerts] Failed to send "${alert.title}": ${result.error}`);
    }
  } catch (error) {
    console.error("[admin-alerts] Failed to send alert:", error);
  }
}

/** Emails the alert recipients after the response, so the action isn't slowed. */
export function notifyAdmins(alert: AdminAlert): void {
  try {
    after(() => sendAdminAlert(alert));
  } catch {
    // Outside a request (scripts, tests): send without waiting.
    void sendAdminAlert(alert);
  }
}
