import { after } from "next/server";

import {
  classifyProviderAlertError,
  sendProviderErrorAlert,
} from "@/lib/email/send-provider-error-alert";
import { getAlertRecipients } from "@/lib/notifications/admin-alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ApiProvider } from "@/types";

/** At most one email per provider and error type in this many seconds. */
const ALERT_WINDOW_SECONDS = 30 * 60;

export type ProviderErrorContext = {
  provider: ApiProvider;
  operation: string;
  error: unknown;
  userId?: string | null;
  orgId?: string | null;
  orgName?: string | null;
  question?: string | null;
  requestId?: string | null;
};

/** Schedule alert after the HTTP response (route handlers). */
export function reportProviderError(context: ProviderErrorContext): void {
  after(async () => {
    await sendAlertSafely(context);
  });
}

/** Await alert directly (already inside background work like import jobs). */
export async function reportProviderErrorAwait(
  context: ProviderErrorContext
): Promise<void> {
  await sendAlertSafely(context);
}

/**
 * A failing key fails every chat, so without a cap the admins would get an
 * email per message. The shared rate-limit bucket allows one per window.
 */
async function claimAlertSlot(key: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("increment_rate_limit_bucket", {
    p_bucket_key: key,
    p_window_seconds: ALERT_WINDOW_SECONDS,
    p_limit: 1,
  });
  if (error || !data) return true;
  return (data as { allowed?: boolean }).allowed !== false;
}

async function sendAlertSafely(context: ProviderErrorContext): Promise<void> {
  try {
    const errorCode = classifyProviderAlertError(context.error);
    if (!(await claimAlertSlot(`alert:provider:${context.provider}:${errorCode}`))) return;

    const result = await sendProviderErrorAlert(
      {
        provider: context.provider,
        operation: context.operation,
        errorCode,
        requestId: context.requestId,
      },
      await getAlertRecipients()
    );

    if (result.devMode) {
      console.warn("[provider-error-alert] Not sent: email isn't set up (RESEND_API_KEY, EMAIL_FROM).");
      return;
    }

    if (!result.ok) {
      console.error("[provider-error-alert] Failed to send email via Resend:", result.error);
    }
  } catch (err) {
    console.error("[provider-error-alert] Failed to send alert:", err);
  }
}
