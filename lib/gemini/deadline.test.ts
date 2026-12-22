import { afterEach, describe, expect, it, vi } from "vitest";

const embedContent = vi.hoisted(() => vi.fn());

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { embedContent };
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));

import {
  isAbortError,
  ProviderTimeoutError,
  withProviderDeadline,
} from "@/lib/gemini/deadline";
import { EMBEDDING_DIMENSION, embedText } from "@/lib/gemini/embeddings";
import { clearGenAIClientCache } from "@/lib/gemini/genai-client";
import { ProviderError } from "@/lib/providers/provider-error";

const never = () => new Promise<never>(() => {});

afterEach(() => {
  vi.useRealTimers();
  embedContent.mockReset();
  clearGenAIClientCache();
  delete process.env.GEMINI_EMBEDDING_TIMEOUT_MS;
});

describe("withProviderDeadline", () => {
  it("rejects at the deadline and aborts the call's signal, even if the call never settles", async () => {
    vi.useFakeTimers();
    let seen: AbortSignal | undefined;
    const pending = withProviderDeadline("embedding", 5_000, (signal) => {
      seen = signal;
      return never();
    });
    const assertion = expect(pending).rejects.toBeInstanceOf(ProviderTimeoutError);

    await vi.advanceTimersByTimeAsync(5_000);
    await assertion;
    expect(seen?.aborted).toBe(true);
  });

  it("stops at once when the client aborts and reports an AbortError", async () => {
    const outer = new AbortController();
    let seen: AbortSignal | undefined;
    const pending = withProviderDeadline(
      "embedding",
      60_000,
      (signal) => {
        seen = signal;
        return never();
      },
      outer.signal
    );
    outer.abort();

    const error = await pending.catch((reason: unknown) => reason);
    expect(isAbortError(error)).toBe(true);
    expect(seen?.aborted).toBe(true);
  });

  it("lets a slow but permitted call finish", async () => {
    vi.useFakeTimers();
    const pending = withProviderDeadline(
      "embedding",
      5_000,
      () => new Promise<string>((resolve) => setTimeout(() => resolve("ok"), 4_000))
    );
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(pending).resolves.toBe("ok");
  });
});

describe("embedText deadline", () => {
  it("turns a provider that never answers into a timed-out provider error", async () => {
    vi.useFakeTimers();
    process.env.GEMINI_EMBEDDING_TIMEOUT_MS = "2000";
    embedContent.mockImplementation(never);

    const pending = embedText("hello", "query", "test-key");
    const assertion = expect(pending).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof ProviderError &&
        error.operation === "embedding" &&
        /timed out after 2000 ms/.test(error.message)
    );
    await vi.advanceTimersByTimeAsync(2_000);
    await assertion;
    expect(embedContent.mock.calls[0][0].config.abortSignal.aborted).toBe(true);
  });

  it("rethrows a client abort without wrapping it as a provider failure", async () => {
    const controller = new AbortController();
    embedContent.mockImplementation(never);

    const pending = embedText("hello", "query", "test-key", { signal: controller.signal });
    controller.abort();

    const error = await pending.catch((reason: unknown) => reason);
    expect(error).not.toBeInstanceOf(ProviderError);
    expect(isAbortError(error)).toBe(true);
  });

  it("still returns normalized embeddings within the deadline", async () => {
    embedContent.mockResolvedValue({
      embeddings: [{ values: Array.from({ length: EMBEDDING_DIMENSION }, () => 2) }],
    });

    const values = await embedText("hello", "query", "test-key");
    expect(values).toHaveLength(EMBEDDING_DIMENSION);
    expect(Math.hypot(...values)).toBeCloseTo(1);
  });
});
