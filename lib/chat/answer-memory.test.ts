import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ searchSimilarChunks: vi.fn() }));
vi.mock("@/lib/rag/search", () => ({ searchSimilarChunks: mocks.searchSimilarChunks }));

import { executeChatAnswer } from "@/lib/chat/answer";
import type { ConversationState } from "@/lib/qualification/conversation-state";

const state: ConversationState = {
  visitorId: "visitor-1",
  profile: {
    name: null,
    email: null,
    phone: null,
    phoneE164: null,
    company: "Blue Lantern Labs",
    team_size: "50",
    budget: null,
    timeline: null,
    use_case: null,
    current_solution: null,
    profile_completeness: 20,
  },
  pendingIntent: null,
  conversationLanguage: "en",
  conversationStage: "discovery",
  qualificationIgnoredCount: 0,
  contactPreference: { email: "unknown", phone: "unknown", whatsapp: "unknown", noContact: false },
};

describe("orchestrated current-chat memory", () => {
  it("answers a correction/recall turn locally without retrieval or a Gemini call", async () => {
    const deltas: string[] = [];
    const result = await executeChatAnswer(
      "org-1",
      "What did I say about my company and hiring volume?",
      {
        conversationState: state,
        conversationMemory: { turns: [] },
        onDelta: (text) => deltas.push(text),
      }
    );

    expect(mocks.searchSimilarChunks).not.toHaveBeenCalled();
    expect(result.timings.skippedRag).toBe(true);
    expect(result.response.answer).toContain("Blue Lantern Labs");
    expect(result.response.answer).toContain("50");
    expect(deltas.join("")).toBe(result.response.answer);
  });

  it("acknowledges a contact preference statement without retrieval or a no-answer", async () => {
    mocks.searchSimilarChunks.mockClear();
    const result = await executeChatAnswer("org-1", "Please email me only, don't call or WhatsApp.", {
      conversationState: {
        ...state,
        contactPreference: { email: "unknown", phone: "unknown", whatsapp: "unknown", noContact: false },
      },
      conversationMemory: { turns: [] },
      onDelta: () => {},
    });

    expect(mocks.searchSimilarChunks).not.toHaveBeenCalled();
    expect(result.response.kind).toBe("answer");
    expect(result.response.answer).toBe("Noted — we'll only contact you by email.");
    expect(result.contactAsk).toBe(false);
    expect(result.stateUpdate?.contactPreference).toMatchObject({
      email: "allowed",
      phone: "declined",
      whatsapp: "declined",
    });
  });

  it("returns prior public sources locally without a retrieval round trip", async () => {
    const result = await executeChatAnswer("org-1", "What source supports that?", {
      conversationState: state,
      conversationMemory: {
        turns: [{
          role: "assistant",
          text: "A previous grounded answer.",
          citations: [{ index: 1, pageTitle: "Product", pageUrl: "https://example.com/product" }],
        }],
      },
    });

    expect(mocks.searchSimilarChunks).not.toHaveBeenCalled();
    expect(result.response.citations[0]).toMatchObject({
      pageUrl: "https://example.com/product",
      chunkId: "memory-1",
    });
  });

  it("restores dashboard facts from memory and applies a corrected hiring volume locally", async () => {
    const result = await executeChatAnswer(
      "org-1",
      "Correction: it is 50, not 500. What do you remember about my company, hiring volume, contact preference, and the source you just used?",
      {
        conversationState: {
          ...state,
          visitorId: null,
          profile: null,
          contactPreference: { email: "unknown", phone: "unknown", whatsapp: "unknown", noContact: false },
        },
        conversationMemory: {
          turns: [
            { role: "user", text: "Our company is Blue Lantern Labs and we are planning 500 hires. Please contact me by email only; do not call or use WhatsApp." },
            { role: "assistant", text: "Thanks for sharing that." },
            { role: "assistant", text: "Structured interviews use role-specific questions.", citations: [{ index: 1, pageTitle: "Structured AI Interviews", pageUrl: "https://example.com/interviews" }] },
          ],
        },
      }
    );

    expect(mocks.searchSimilarChunks).not.toHaveBeenCalled();
    expect(result.response.answer).toContain("Blue Lantern Labs");
    expect(result.response.answer).toContain("50");
    expect(result.response.answer).not.toContain("500");
    expect(result.response.answer).toContain("email only");
    expect(result.response.answer).toContain("not by phone or WhatsApp");
    expect(result.response.citations[0]).toMatchObject({
      pageUrl: "https://example.com/interviews",
    });
    expect(result.stateUpdate?.contactPreference).toEqual({
      email: "allowed",
      phone: "declined",
      whatsapp: "declined",
      noContact: false,
    });
  });
});
