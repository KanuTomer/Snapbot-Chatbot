import { escapeHtml, sendEmail } from "@/lib/email/send-email";
import type { ApiProvider } from "@/types";

export type ProviderErrorAlertPayload = {
  provider: ApiProvider;
  operation: string;
  errorCode: ProviderAlertErrorCode;
  requestId?: string | null;
};

export type ProviderAlertErrorCode =
  | "authentication_failed"
  | "rate_limited"
  | "timeout"
  | "provider_unavailable"
  | "provider_failure";

export function classifyProviderAlertError(error: unknown): ProviderAlertErrorCode {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const normalized = message.toLowerCase();

  if (
    /\b(401|403)\b/.test(normalized) ||
    normalized.includes("api key") ||
    normalized.includes("credential") ||
    normalized.includes("permission denied") ||
    normalized.includes("unauthorized")
  ) {
    return "authentication_failed";
  }
  if (
    /\b429\b/.test(normalized) ||
    normalized.includes("rate limit") ||
    normalized.includes("quota") ||
    normalized.includes("resource exhausted")
  ) {
    return "rate_limited";
  }
  if (
    normalized.includes("timeout") ||
    normalized.includes("timed out") ||
    normalized.includes("abort") ||
    normalized.includes("etimedout")
  ) {
    return "timeout";
  }
  if (
    /\b5\d\d\b/.test(normalized) ||
    normalized.includes("unavailable") ||
    normalized.includes("connection reset") ||
    normalized.includes("econnreset")
  ) {
    return "provider_unavailable";
  }
  return "provider_failure";
}

function safeMetadata(value: string | null | undefined, fallback: string): string {
  const sanitized = value?.replace(/[^a-zA-Z0-9_.:-]/g, "").slice(0, 100);
  return sanitized || fallback;
}

export function buildProviderErrorAlertHtml(
  payload: ProviderErrorAlertPayload,
  sentAt = new Date(),
): string {
  const operation = safeMetadata(payload.operation, "unknown");
  const requestId = safeMetadata(payload.requestId, "N/A");

  return `
    <h2>Provider error alert</h2>
    <table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
      <tr><td><strong>Provider</strong></td><td>${escapeHtml(payload.provider)}</td></tr>
      <tr><td><strong>Operation</strong></td><td>${escapeHtml(operation)}</td></tr>
      <tr><td><strong>Error category</strong></td><td>${escapeHtml(payload.errorCode)}</td></tr>
      <tr><td><strong>Request ID</strong></td><td>${escapeHtml(requestId)}</td></tr>
    </table>
    <p style="color:#666;font-size:12px;margin-top:16px">Sent at ${sentAt.toISOString()}</p>
  `;
}

/**
 * Emails the alert to `recipients` (the active staff admins, plus
 * PROVIDER_ALERT_EMAIL when set). Nothing is sent without recipients or
 * without email being set up.
 */
export async function sendProviderErrorAlert(
  payload: ProviderErrorAlertPayload,
  recipients: string[],
): Promise<{ ok: boolean; devMode?: boolean; error?: string }> {
  const to = [...recipients, process.env.PROVIDER_ALERT_EMAIL?.trim() ?? ""].filter(Boolean);
  if (to.length === 0) {
    return { ok: false, devMode: true, error: "Provider alerting is not configured" };
  }

  const operation = safeMetadata(payload.operation, "unknown");
  const result = await sendEmail({
    to,
    subject: `[SnapBot] ${payload.provider} error — ${operation}`,
    html: buildProviderErrorAlertHtml(payload),
  });
  if (result.skipped) {
    return { ok: false, devMode: true, error: "Provider alerting is not configured" };
  }
  if (!result.ok) {
    console.error(`[provider-error-alert] ${result.error}`);
    return { ok: false, error: "Failed to send provider error alert" };
  }

  console.info(
    `[provider-error-alert] Alert sent (${payload.provider}/${operation}/${payload.errorCode})`,
  );
  return { ok: true };
}

