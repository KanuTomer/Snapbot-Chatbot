import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RetrievalResult } from "@/types";

const mocks = vi.hoisted(() => ({
  getCachedAnswer: vi.fn(),
  searchSimilarChunks: vi.fn(),
  streamChatAnswer: vi.fn(),
  generateChatAnswer: vi.fn(),
  composeQualificationAnswer: vi.fn(),
}));

vi.mock("@/lib/chat/answer-cache", () => ({
  getCachedAnswer: mocks.getCachedAnswer,
  scheduleCachedAnswer: vi.fn(),
}));
vi.mock("@/lib/rag/search", () => ({
  searchSimilarChunks: mocks.searchSimilarChunks,
}));
vi.mock("@/lib/gemini/chat-stream", () => ({
  streamChatAnswer: mocks.streamChatAnswer,
}));
vi.mock("@/lib/gemini/chat", () => ({
  generateChatAnswer: mocks.generateChatAnswer,
}));
vi.mock("@/lib/qualification/follow-up", () => ({
  composeQualificationAnswer: mocks.composeQualificationAnswer,
}));
vi.mock("@/lib/chat/orchestrator-flag", () => ({
  isConversationOrchestratorEnabled: () => false,
}));
vi.mock("@/lib/chat-history/schedule", () => ({
  scheduleChatHistorySave: vi.fn(),
}));
vi.mock("@/lib/qualification/schedule", () => ({
  scheduleQualificationAnalysis: vi.fn(),
}));
vi.mock("@/lib/chat/retrieval-log", () => ({
  scheduleChunkRetrievalLog: vi.fn(),
}));
vi.mock("@/lib/qualification/conversation-state", () => ({
  applyConversationChanges: vi.fn(),
  inferConversationStage: vi.fn(),
  loadConversationState: vi.fn(),
  scheduleConversationStateMerge: vi.fn(),
}));

import { executeChatAnswer } from "@/lib/chat/answer";

const CHUNK: RetrievalResult = {
  id: "chunk-1",
  content: "SnapBot documentation",
  chunkIndex: 0,
  pageTitle: "Docs",
  pageUrl: "https://example.com/docs",
  importedPageId: "page-1",
  importJobId: "import-1",
  similarity: 0.95,
};

describe("chat answer streaming safeguards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedAnswer.mockResolvedValue(null);
    mocks.searchSimilarChunks.mockResolvedValue([CHUNK]);
    mocks.composeQualificationAnswer.mockImplementation(
      async (answer: string) => ({ text: answer, pending: null })
    );
  });

  it("retries a malformed control prefix once through the JSON generator", async () => {
    mocks.streamChatAnswer.mockImplementation(async function* () {
      throw new Error("Invalid streaming response control header");
    });
    mocks.generateChatAnswer.mockResolvedValue({
      answer: "Fallback answer",
      canAnswer: true,
      citationIndices: [1],
    });
    const deltas: string[] = [];

    const result = await executeChatAnswer("org-1", "What is SnapBot?", {
      apiKey: "test-gemini-key",
      onDelta: (text) => deltas.push(text),
    });

    expect(mocks.generateChatAnswer).toHaveBeenCalledTimes(1);
    expect(deltas).toEqual(["Fallback answer"]);
    expect(result.response.answer).toBe("Fallback answer");
    expect(result.response.citations).toHaveLength(1);
  });

  it("does not retry after user-visible text has already started", async () => {
    mocks.streamChatAnswer.mockImplementation(async function* () {
      yield { type: "delta", text: "Partial answer" };
      throw new Error("Invalid streaming response control header");
    });

    await expect(
      executeChatAnswer("org-1", "What is SnapBot?", {
        apiKey: "test-gemini-key",
        onDelta: vi.fn(),
      })
    ).rejects.toThrow("Invalid streaming response control header");
    expect(mocks.generateChatAnswer).not.toHaveBeenCalled();
  });

  it("keeps multiline streamed text exactly equal to the committed answer", async () => {
    const knowledgeAnswer = "First paragraph.\n\n- First item\n- Second item";
    const suffix = "\n\nCould you share what you need this for?";
    mocks.streamChatAnswer.mockImplementation(async function* () {
      yield { type: "delta", text: "First paragraph.\n\n" };
      yield { type: "delta", text: "- First item\n- Second item" };
      yield {
        type: "done",
        fullText: knowledgeAnswer,
        canAnswer: true,
        citationIndices: [1],
      };
    });
    mocks.composeQualificationAnswer.mockResolvedValue({
      text: knowledgeAnswer + suffix,
      pending: null,
    });
    const deltas: string[] = [];

    const result = await executeChatAnswer("org-1", "List the features", {
      apiKey: "test-gemini-key",
      onDelta: (text) => deltas.push(text),
    });

    expect(deltas.join("")).toBe(result.response.answer);
    expect(result.response.answer).toBe(knowledgeAnswer + suffix);
  });
});
