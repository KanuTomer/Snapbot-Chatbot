import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCachedAnswer: vi.fn(),
  searchSimilarChunks: vi.fn(),
  extractOrgContactInfo: vi.fn(),
}));

vi.mock("@/lib/chat/answer-cache", () => ({
  getCachedAnswer: mocks.getCachedAnswer,
  scheduleCachedAnswer: vi.fn(),
}));
vi.mock("@/lib/rag/search", () => ({ searchSimilarChunks: mocks.searchSimilarChunks }));
vi.mock("@/lib/chat/contact-from-knowledge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/contact-from-knowledge")>()),
  extractOrgContactInfo: mocks.extractOrgContactInfo,
}));
vi.mock("@/lib/chat/orchestrator-flag", () => ({
  isConversationOrchestratorEnabled: () => false,
}));

import { executeChatAnswer } from "@/lib/chat/answer";
import { resolveAssistantSettings } from "@/lib/chat/assistant-settings";
import {
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  EMPTY_ORG_ASSISTANT_SETTINGS,
} from "@/lib/validations/assistant-settings";

describe("retrieval settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedAnswer.mockResolvedValue(null);
    // No chunks: the answer is a no-answer, so no Gemini call is made.
    mocks.searchSimilarChunks.mockResolvedValue([]);
    mocks.extractOrgContactInfo.mockResolvedValue({
      contact: { emails: [], phones: [], tollFree: [] },
      pagesScanned: 0,
      cached: false,
    });
  });

  const tuned = resolveAssistantSettings(
    { ...DEFAULT_PLATFORM_ASSISTANT_SETTINGS, retrievalChunkLimit: 7, retrievalSimilarityThreshold: 0.6 },
    EMPTY_ORG_ASSISTANT_SETTINGS
  );

  it("searches and caches with the sitewide chunk limit and threshold", async () => {
    await executeChatAnswer("org-1", "What is the payload?", {
      apiKey: "test-key",
      knowledgeRevision: 1,
      assistantSettings: tuned,
    });
    expect(mocks.searchSimilarChunks).toHaveBeenCalledWith(
      "org-1",
      "What is the payload?",
      expect.objectContaining({ limit: 7, threshold: 0.6 })
    );
    expect(mocks.getCachedAnswer).toHaveBeenCalledWith(
      "org-1",
      "What is the payload?",
      expect.objectContaining({ limit: 7, threshold: 0.6, settingsFingerprint: tuned.fingerprint })
    );
  });

  it("uses 5 and 0.5 by default, and an API caller's explicit values win", async () => {
    await executeChatAnswer("org-1", "What is the payload?", { apiKey: "test-key" });
    expect(mocks.searchSimilarChunks).toHaveBeenLastCalledWith(
      "org-1",
      "What is the payload?",
      expect.objectContaining({ limit: 5, threshold: 0.5 })
    );

    await executeChatAnswer("org-1", "What is the payload?", {
      apiKey: "test-key",
      limit: 3,
      threshold: 0.4,
      assistantSettings: tuned,
    });
    expect(mocks.searchSimilarChunks).toHaveBeenLastCalledWith(
      "org-1",
      "What is the payload?",
      expect.objectContaining({ limit: 3, threshold: 0.4 })
    );
  });

  it("uses the org's no-answer wording", async () => {
    const settings = resolveAssistantSettings(DEFAULT_PLATFORM_ASSISTANT_SETTINGS, {
      ...EMPTY_ORG_ASSISTANT_SETTINGS,
      messages: { noAnswer: { en: "Sorry, I can't find that." } },
    });
    const result = await executeChatAnswer("org-1", "What is the payload?", {
      apiKey: "test-key",
      assistantSettings: settings,
    });
    expect(result.response).toMatchObject({ kind: "no_answer", answer: "Sorry, I can't find that." });
  });
});
