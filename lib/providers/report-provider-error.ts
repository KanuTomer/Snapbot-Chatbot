import { after } from "next/server";

import {
  classifyProviderAlertError,
  sendProviderErrorAlert,
} from "@/lib/email/send-provider-error-alert";
import type { ApiProvider } from "@/types";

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

async function sendAlertSafely(context: ProviderErrorContext): Promise<void> {
  try {
    const result = await buildAndSendAlert(context);

    if (result.devMode) {
      console.warn(
        "[provider-error-alert] Alerting is not configured. Set RESEND_API_KEY, EMAIL_FROM, and PROVIDER_ALERT_EMAIL."
      );
      return;
    }

    if (!result.ok) {
      console.error(
        "[provider-error-alert] Failed to send email via Resend:",
        result.error
      );
    }
  } catch (err) {
    console.error("[provider-error-alert] Failed to send alert:", err);
  }
}

async function buildAndSendAlert(
  context: ProviderErrorContext
): Promise<{ ok: boolean; devMode?: boolean; error?: string }> {
  return sendProviderErrorAlert({
    provider: context.provider,
    operation: context.operation,
    errorCode: classifyProviderAlertError(context.error),
    requestId: context.requestId,
  });
}
