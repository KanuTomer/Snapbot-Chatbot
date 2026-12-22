/**
 * Public error body for dashboard and API chat requests that fail before an
 * answer starts. One shape serves the JSON route and the SSE route, so the
 * client can tell a rate limit (wait) from maintenance, a missing provider
 * key or an outage (try later) without parsing prose.
 */
export type ChatErrorBody = {
  error: string;
  message: string;
  /** Stable, non-secret reason from the prepare RPC (e.g. `maintenance`). */
  reason: string;
  requestId: string;
  retryAfterSeconds?: number;
};

const OTHER_REASONS: Record<string, string> = {
  provider_unavailable:
    "No AI provider key is configured. Ask a SnapBot admin to add one in Admin → Provider Keys.",
  maintenance: "Chat is paused for maintenance. Please try again shortly.",
  session_in_flight: "Another message is still being processed. Please wait for it to finish.",
  not_member: "You don't have access to this organization's chat.",
  invalid_request: "The chat request was invalid.",
};

export function chatPreparationErrorBody(
  reason: string,
  requestId: string,
  retryAfterSeconds?: number
): ChatErrorBody {
  if (reason.startsWith("rate_limit")) {
    return {
      error: "rate_limited",
      message: "Too many messages. Please wait a moment and try again.",
      reason,
      requestId,
      ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
    };
  }

  return {
    error: "chat_unavailable",
    message: OTHER_REASONS[reason] ?? "Chat is unavailable right now. Please try again shortly.",
    reason,
    requestId,
  };
}

export function chatServiceErrorBody(requestId: string): ChatErrorBody {
  return {
    error: "service_unavailable",
    message: "Chat is temporarily unavailable. Please try again.",
    reason: "service_unavailable",
    requestId,
  };
}

/** Headers for a preparation failure: request ID, plus Retry-After when known. */
export function chatErrorHeaders(
  requestId: string,
  retryAfterSeconds?: number
): Record<string, string> {
  const headers: Record<string, string> = { "X-Request-Id": requestId };
  if (retryAfterSeconds) headers["Retry-After"] = String(retryAfterSeconds);
  return headers;
}
