import type {
  ChatContactInfo,
  ChatCitation,
  ChatLanguage,
  ChatResponseKind,
} from "@/types";

export type ChatStreamDonePayload = {
  citations: ChatCitation[];
  kind: ChatResponseKind;
  language: ChatLanguage;
  available: boolean;
  contact?: ChatContactInfo;
};

export type ChatStreamCallbacks = {
  onDelta?: (text: string) => void;
  onDone?: (payload: ChatStreamDonePayload) => void;
  onError?: (message: string) => void;
};

export type ChatStreamRequestBody = {
  question: string;
  importJobId?: string;
  limit?: number;
  threshold?: number;
  browserLocale?: string;
  chatSessionId?: string;
};

function isDeltaPayload(value: unknown): value is { text: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { text?: unknown }).text === "string"
  );
}

function isDonePayload(value: unknown): value is ChatStreamDonePayload {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<ChatStreamDonePayload>;
  return (
    Array.isArray(candidate.citations) &&
    typeof candidate.kind === "string" &&
    typeof candidate.language === "string" &&
    typeof candidate.available === "boolean"
  );
}

function isErrorPayload(value: unknown): value is { message: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { message?: unknown }).message === "string"
  );
}

/**
 * Minimal SSE consumer for `POST .../chat/stream`. Framework-agnostic —
 * usable from the dashboard tester today and the widget later.
 */
export async function consumeChatStream(
  url: string,
  body: ChatStreamRequestBody,
  callbacks: ChatStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    let message = "Failed to start chat stream";
    try {
      const data = (await response.json()) as { error?: string };
      message = data?.error ?? message;
    } catch {
      // ignore — keep default message
    }
    callbacks.onError?.(message);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const rawEvent = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);

      const eventMatch = rawEvent.match(/^event:\s*(.+)$/m);
      const dataMatch = rawEvent.match(/^data:\s*(.+)$/m);

      if (eventMatch && dataMatch) {
        const eventName = eventMatch[1].trim();
        try {
          const payload: unknown = JSON.parse(dataMatch[1]);
          if (eventName === "delta" && isDeltaPayload(payload)) {
            callbacks.onDelta?.(payload.text);
          } else if (eventName === "done" && isDonePayload(payload)) {
            callbacks.onDone?.(payload);
          } else if (eventName === "error" && isErrorPayload(payload)) {
            callbacks.onError?.(payload.message);
          }
        } catch {
          // Ignore malformed SSE frames
        }
      }

      separatorIndex = buffer.indexOf("\n\n");
    }
  }
}
