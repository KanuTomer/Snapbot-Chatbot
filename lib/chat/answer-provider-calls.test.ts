import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RetrievalResult } from "@/types";

const mocks = vi.hoisted(() => ({
  searchSimilarChunks: vi.fn(),
  streamChatAnswer: vi.fn(),
  generateChatAnswer: vi.fn(),
}));

vi.mock("@/lib/chat/answer-cache", () => ({
  getCachedAnswer: vi.fn(async () => null),
  scheduleCachedAnswer: vi.fn(),
}));
vi.mock("@/lib/rag/search", () => ({ searchSimilarChunks: mocks.searchSimilarChunks }));
vi.mock("@/lib/gemini/chat-stream", () => ({ streamChatAnswer: mocks.streamChatAnswer }));
vi.mock("@/lib/gemini/chat", () => ({ generateChatAnswer: mocks.generateChatAnswer }));
vi.mock("@/lib/chat/contact-from-knowledge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/contact-from-knowledge")>()),
  extractOrgContactInfo: vi.fn(async () => ({
    contact: { emails: [], phones: [], tollFree: [] },
    pagesScanned: 0,
    cached: false,
  })),
}));
vi.mock("@/lib/chat/orchestrator-flag", () => ({ isConversationOrchestratorEnabled: () => true }));

import { getCachedAnswer } from "@/lib/chat/answer-cache";
import { executeChatAnswer } from "@/lib/chat/answer";

const CHUNK: RetrievalResult = {
  id: "chunk-1",
  content: "The Dost carries 1.5 tonnes.",
  chunkIndex: 0,
  pageTitle: "Dost",
  pageUrl: "https://example.com/dost",
  importedPageId: "page-1",
  importJobId: "import-1",
  similarity: 0.9,
};

const STATE = {
  visitorId: null,
  profile: null,
  pendingIntent: null,
  conversationLanguage: null,
  conversationStage: null,
  qualificationIgnoredCount: 0,
  contactPreference: { email: "unknown", phone: "unknown", whatsapp: "unknown", noContact: false },
} as const;

let infoSpy: ReturnType<typeof vi.spyOn>;

function chatPerfLines(): Record<string, unknown>[] {
  return infoSpy.mock.calls
    .map(([line]) => {
      try {
        return JSON.parse(String(line)) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is Record<string, unknown> => entry?.type === "chat_perf");
}

function ask(options: { signal?: AbortSignal } = {}) {
  return executeChatAnswer("org-1", "What payload does the Dost carry?", {
    apiKey: "test-key",
    conversationState: { ...STATE, contactPreference: { ...STATE.contactPreference } },
    conversationMemory: { turns: [] } as never,
    history: { source: "dashboard" },
    requestId: "req-42",
    onDelta: () => {},
    ...options,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  mocks.searchSimilarChunks.mockResolvedValue([CHUNK]);
});

afterEach(() => {
  infoSpy.mockRestore();
});

describe("provider call counting in chat_perf", () => {
  it("counts both generation attempts when the stream falls back to JSON", async () => {
    mocks.streamChatAnswer.mockImplementation(async function* () {
      throw new Error("Invalid streaming response control header");
    });
    mocks.generateChatAnswer.mockResolvedValue({
      answer: "It carries 1.5 tonnes.",
      canAnswer: true,
      citationIndices: [1],
    });

    const result = await ask();

    expect(result.timings).toMatchObject({ embedCalls: 1, llmCalls: 2, llmFallback: "malformed_prefix" });
    expect(chatPerfLines()).toEqual([
      expect.objectContaining({
        requestId: "req-42",
        outcome: "ok",
        embed_calls: 1,
        llm_calls: 2,
        llm_fallback: "malformed_prefix",
      }),
    ]);
  });

  it("counts the generation call behind a provider no-answer", async () => {
    mocks.streamChatAnswer.mockImplementation(async function* () {
      yield {
        type: "done",
        fullText: "",
        canAnswer: false,
        citationIndices: [],
        metrics: { chunks: 1, noAnswerBodyChars: 0 },
      };
    });

    const result = await ask();

    expect(result.response.kind).toBe("no_answer");
    expect(chatPerfLines()[0]).toMatchObject({
      outcome: "ok",
      embed_calls: 1,
      llm_calls: 1,
      t_contact: expect.any(Number),
      contact_pages: 0,
      contact_cached: false,
    });
  });

  it("logs a failed answer with its attempts before rethrowing", async () => {
    mocks.streamChatAnswer.mockImplementation(async function* () {
      throw new Error("Gemini quota exceeded");
    });

    await expect(ask()).rejects.toThrow("Gemini quota exceeded");
    expect(chatPerfLines()).toEqual([
      expect.objectContaining({ requestId: "req-42", outcome: "error", embed_calls: 1, llm_calls: 1 }),
    ]);
  });

  it("logs a client disconnect as cancelled, not as an error", async () => {
    const controller = new AbortController();
    mocks.searchSimilarChunks.mockImplementation(async () => {
      controller.abort();
      throw new DOMException("The operation was aborted.", "AbortError");
    });

    await expect(ask({ signal: controller.signal })).rejects.toThrow(/aborted/);
    expect(chatPerfLines()[0]).toMatchObject({ outcome: "cancelled", embed_calls: 1, llm_calls: 0 });
    expect(mocks.streamChatAnswer).not.toHaveBeenCalled();
  });

  it("passes the abort signal to retrieval and generation", async () => {
    const controller = new AbortController();
    mocks.streamChatAnswer.mockImplementation(async function* () {
      yield { type: "delta", text: "It carries 1.5 tonnes." };
      yield {
        type: "done",
        fullText: "It carries 1.5 tonnes.",
        canAnswer: true,
        citationIndices: [1],
        metrics: { chunks: 1 },
      };
    });

    await ask({ signal: controller.signal });

    const retrievalSignal: AbortSignal = mocks.searchSimilarChunks.mock.calls[0][2].signal;
    expect(retrievalSignal.aborted).toBe(false);
    controller.abort();
    expect(retrievalSignal.aborted).toBe(true);
    expect(mocks.streamChatAnswer.mock.calls[0][7]).toBe(controller.signal);
  });
});

describe("retrieval alongside the cache lookup", () => {
  const CACHED = { answer: "It carries 1.5 tonnes.", citations: [] };

  it("starts retrieval before the cache lookup finishes", async () => {
    let finishLookup: (value: null) => void = () => {};
    vi.mocked(getCachedAnswer).mockImplementationOnce(
      () => new Promise((resolve) => { finishLookup = resolve; })
    );
    mocks.streamChatAnswer.mockImplementation(async function* () {
      yield { type: "done", fullText: "", canAnswer: false, citationIndices: [], metrics: { chunks: 1 } };
    });

    const answer = ask();
    await vi.waitFor(() => expect(mocks.searchSimilarChunks).toHaveBeenCalled());
    finishLookup(null);
    await answer;

    expect(chatPerfLines()[0]).toMatchObject({ cache_hit: false, embed_calls: 1, llm_calls: 1 });
    expect(chatPerfLines()[0].embed_discarded).toBeUndefined();
  });

  it("cancels retrieval on a cache hit and answers from the cache", async () => {
    vi.mocked(getCachedAnswer).mockResolvedValueOnce(CACHED as never);

    const result = await ask();

    expect(result.response.answer).toContain("1.5 tonnes");
    const retrievalSignal: AbortSignal = mocks.searchSimilarChunks.mock.calls[0][2].signal;
    expect(retrievalSignal.aborted).toBe(true);
    expect(mocks.streamChatAnswer).not.toHaveBeenCalled();
    expect(chatPerfLines()[0]).toMatchObject({ cache_hit: true, embed_calls: 1, embed_discarded: true, llm_calls: 0 });
  });

  it("ignores a retrieval failure when the cache answers", async () => {
    vi.mocked(getCachedAnswer).mockResolvedValueOnce(CACHED as never);
    mocks.searchSimilarChunks.mockRejectedValue(new Error("embedding quota exceeded"));

    const result = await ask();

    expect(result.response.answer).toContain("1.5 tonnes");
    expect(chatPerfLines()[0]).toMatchObject({ outcome: "ok", cache_hit: true });
  });
});
