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
  showContactBlock?: boolean;
};

/**
 * Why a stream did not finish with a `done` event:
 * - `http`: the request was refused before streaming (status and the typed
 *   error body).
 * - `server`: the server sent an `error` event.
 * - `incomplete`: the connection ended without a terminal event, so any text
 *   already shown is a partial answer.
 */
export type ChatStreamError =
  | {
      kind: "http";
      status: number;
      message: string;
      reason?: string;
      requestId?: string;
      retryAfterSeconds?: number;
    }
  | { kind: "server"; message: string; requestId?: string }
  | { kind: "incomplete"; message: string };

export type ChatStreamOutcome = "done" | "error" | "incomplete";

export type ChatStreamCallbacks = {
  onDelta?: (text: string) => void;
  onDone?: (payload: ChatStreamDonePayload) => void;
  onError?: (error: ChatStreamError) => void;
};

export type ChatStreamRequestBody = {
  question: string;
  importJobId?: string;
  limit?: number;
  threshold?: number;
  browserLocale?: string;
  chatSessionId?: string;
  /** A suggested-FAQ chip was clicked. */
  fromFaq?: boolean;
};

const DEFAULT_START_ERROR = "Failed to start chat stream";
export const INCOMPLETE_STREAM_MESSAGE =
  "The reply was interrupted before it finished. Please try again.";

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

function isErrorPayload(
  value: unknown
): value is { message: string; requestId?: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { message?: unknown }).message === "string"
  );
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

async function startError(response: Response): Promise<ChatStreamError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON; keep the defaults below.
  }
  const record = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const retryAfter = Number(response.headers.get("Retry-After"));
  return {
    kind: "http",
    status: response.status,
    message:
      optionalString(record.message) ?? optionalString(record.error) ?? DEFAULT_START_ERROR,
    reason: optionalString(record.reason),
    requestId:
      optionalString(record.requestId) ?? response.headers.get("X-Request-Id") ?? undefined,
    retryAfterSeconds:
      typeof record.retryAfterSeconds === "number"
        ? record.retryAfterSeconds
        : Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter
          : undefined,
  };
}

type ParsedEvent = { name: string; payload: unknown };

/** Parses one SSE block; returns null for comments or malformed frames. */
function parseEvent(rawEvent: string): ParsedEvent | null {
  let name = "message";
  const data: string[] = [];
  for (const line of rawEvent.split(/\r?\n/)) {
    if (line.startsWith("event:")) name = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  if (data.length === 0) return null;
  try {
    return { name, payload: JSON.parse(data.join("\n")) };
  } catch {
    return null;
  }
}

/**
 * SSE consumer for `POST .../chat/stream`. Every call ends in exactly one of
 * `onDone` or `onError`, and the resolved outcome says which:
 * - a stream that closes without a `done` or `error` event is `incomplete`;
 * - malformed frames are skipped, but exceptions thrown by callbacks
 *   propagate to the caller instead of being swallowed;
 * - aborting through `signal` rejects with the fetch AbortError.
 */
export async function consumeChatStream(
  url: string,
  body: ChatStreamRequestBody,
  callbacks: ChatStreamCallbacks,
  signal?: AbortSignal
): Promise<ChatStreamOutcome> {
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
    callbacks.onError?.(await startError(response));
    return "error";
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  // Returns the terminal outcome, or null to keep reading.
  const dispatch = (event: ParsedEvent): ChatStreamOutcome | null => {
    if (event.name === "delta" && isDeltaPayload(event.payload)) {
      callbacks.onDelta?.(event.payload.text);
      return null;
    }
    if (event.name === "done" && isDonePayload(event.payload)) {
      callbacks.onDone?.(event.payload);
      return "done";
    }
    if (event.name === "error" && isErrorPayload(event.payload)) {
      callbacks.onError?.({
        kind: "server",
        message: event.payload.message,
        requestId: optionalString(event.payload.requestId),
      });
      return "error";
    }
    return null;
  };

  const drain = (flush: boolean): ChatStreamOutcome | null => {
    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const rawEvent = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      const event = parseEvent(rawEvent);
      const outcome = event ? dispatch(event) : null;
      if (outcome) return outcome;
      separatorIndex = buffer.indexOf("\n\n");
    }
    if (flush && buffer.trim()) {
      const event = parseEvent(buffer);
      buffer = "";
      return event ? dispatch(event) : null;
    }
    return null;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        const outcome = drain(true);
        if (outcome) return outcome;
        callbacks.onError?.({ kind: "incomplete", message: INCOMPLETE_STREAM_MESSAGE });
        return "incomplete";
      }
      buffer += decoder.decode(value, { stream: true });
      const outcome = drain(false);
      if (outcome) return outcome;
    }
  } finally {
    // Stop the connection once a terminal event arrived (or on any throw).
    reader.cancel().catch(() => {});
  }
}
