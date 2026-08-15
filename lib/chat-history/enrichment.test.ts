import { describe, expect, it } from "vitest";

import {
  deriveIntent,
  deriveLeadScore,
  deriveSentiment,
} from "@/lib/chat-history/enrichment";
import type { ChatResponse } from "@/types";

const answerResponse: ChatResponse = {
  answer: "Thanks for asking. Here is the info.",
  citations: [],
  available: true,
  language: "en",
  kind: "answer",
};

describe("chat history enrichment", () => {
  it("detects sales intent", () => {
    expect(deriveIntent("What is your pricing plan?", answerResponse)).toBe(
      "sales"
    );
  });

  it("marks unanswered", () => {
    expect(
      deriveIntent("Hello", {
        ...answerResponse,
        kind: "no_answer",
        available: false,
      })
    ).toBe("unanswered");
  });

  it("scores lead signals provisionally (canonical score lives in lead_score_results)", () => {
    const score = deriveLeadScore(
      "I want a quote, email me at lead@example.com",
      answerResponse
    );
    expect(score).toBeGreaterThan(20);
    expect(score).toBeLessThanOrEqual(40);
  });

  it("detects positive sentiment", () => {
    expect(deriveSentiment("thanks", "great answer")).toBe("positive");
  });
});
