import { afterEach, describe, expect, it, vi } from "vitest";

import {
  consumeChatStream,
  type ChatStreamCallbacks,
  type ChatStreamError,
} from "@/lib/chat/stream-client";

const DONE = {
  citations: [{ index: 1, pageTitle: "Docs", pageUrl: "https://example.com" }],
  kind: "answer",
  language: "en",
  available: true,
};

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function streamResponse(chunks: string[], init: ResponseInit = {}): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200, ...init });
}

function mockFetch(response: Response) {
  vi.stubGlobal("fetch", vi.fn(async () => response));
}

function recorder() {
  const deltas: string[] = [];
  const done: unknown[] = [];
  const errors: ChatStreamError[] = [];
  const callbacks: ChatStreamCallbacks = {
    onDelta: (text) => deltas.push(text),
    onDone: (payload) => done.push(payload),
    onError: (error) => errors.push(error),
  };
  return { deltas, done, errors, callbacks };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("consumeChatStream", () => {
  it("delivers deltas then the final payload with citations", async () => {
    mockFetch(streamResponse([sse("delta", { text: "Hel" }), sse("delta", { text: "lo" }), sse("done", DONE)]));
    const r = recorder();

    await expect(consumeChatStream("/chat", { question: "hi" }, r.callbacks)).resolves.toBe("done");
    expect(r.deltas.join("")).toBe("Hello");
    expect(r.done).toEqual([DONE]);
    expect(r.errors).toEqual([]);
  });

  it("parses events split across network chunks and a final frame without a blank line", async () => {
    const frame = sse("delta", { text: "split" });
    mockFetch(streamResponse([frame.slice(0, 10), frame.slice(10), `event: done\ndata: ${JSON.stringify(DONE)}`]));
    const r = recorder();

    await expect(consumeChatStream("/chat", { question: "hi" }, r.callbacks)).resolves.toBe("done");
    expect(r.deltas).toEqual(["split"]);
    expect(r.done).toHaveLength(1);
  });

  it("reports a server error event as a terminal error", async () => {
    mockFetch(
      streamResponse([
        sse("delta", { text: "partial" }),
        sse("error", { message: "The chat service is temporarily unavailable.", requestId: "req-1" }),
      ])
    );
    const r = recorder();

    await expect(consumeChatStream("/chat", { question: "hi" }, r.callbacks)).resolves.toBe("error");
    expect(r.errors).toEqual([
      { kind: "server", message: "The chat service is temporarily unavailable.", requestId: "req-1" },
    ]);
    expect(r.done).toEqual([]);
  });

  it("treats a stream that ends after deltas without done as incomplete", async () => {
    mockFetch(streamResponse([sse("delta", { text: "Half an ans" })]));
    const r = recorder();

    await expect(consumeChatStream("/chat", { question: "hi" }, r.callbacks)).resolves.toBe("incomplete");
    expect(r.deltas).toEqual(["Half an ans"]);
    expect(r.done).toEqual([]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].kind).toBe("incomplete");
  });

  it("skips malformed frames but still requires a terminal event", async () => {
    mockFetch(
      streamResponse([
        "event: delta\ndata: {not json\n\n",
        sse("delta", { text: "ok" }),
        sse("done", DONE),
      ])
    );
    const r = recorder();

    await expect(consumeChatStream("/chat", { question: "hi" }, r.callbacks)).resolves.toBe("done");
    expect(r.deltas).toEqual(["ok"]);
  });

  it("propagates exceptions thrown by callbacks instead of swallowing them", async () => {
    mockFetch(streamResponse([sse("delta", { text: "boom" }), sse("done", DONE)]));

    await expect(
      consumeChatStream("/chat", { question: "hi" }, {
        onDelta: () => {
          throw new Error("render failed");
        },
      })
    ).rejects.toThrow("render failed");
  });

  it("rejects with the abort error when the caller aborts", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const encoder = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({
          start(stream) {
            stream.enqueue(encoder.encode(sse("delta", { text: "x" })));
            init?.signal?.addEventListener("abort", () =>
              stream.error(new DOMException("Aborted", "AbortError"))
            );
          },
        });
        return new Response(body);
      })
    );
    const r = recorder();
    const pending = consumeChatStream("/chat", { question: "hi" }, r.callbacks, controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();

    await expect(pending).rejects.toThrow(/abort/i);
    expect(r.errors).toEqual([]);
  });

  it("keeps the status, reason and retry guidance for refusals", async () => {
    mockFetch(
      new Response(
        JSON.stringify({
          error: "rate_limited",
          message: "Too many messages. Please wait a moment and try again.",
          reason: "rate_limit_org",
          requestId: "req-3",
        }),
        { status: 429, headers: { "Retry-After": "12" } }
      )
    );
    const r = recorder();

    await consumeChatStream("/chat", { question: "hi" }, r.callbacks);
    expect(r.errors[0]).toMatchObject({
      kind: "http",
      status: 429,
      reason: "rate_limit_org",
      retryAfterSeconds: 12,
      message: "Too many messages. Please wait a moment and try again.",
    });
  });
});
