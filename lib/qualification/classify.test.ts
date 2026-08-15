import { describe, expect, it } from "vitest";

import { classifyTurn } from "@/lib/qualification/classify";
import { extractLeadEntities } from "@/lib/qualification/extract";
import type { PendingIntent } from "@/lib/qualification/conversation-state";

function pending(field: PendingIntent["field"]): PendingIntent {
  return {
    field,
    question: "test?",
    askedAt: new Date().toISOString(),
    attempts: 1,
    ignoredCount: 0,
    source: "follow_up",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
}

describe("extractLeadEntities", () => {
  it("extracts bare phone numbers", () => {
    const result = extractLeadEntities("9140100267");
    expect(result.byField.phone?.value).toBe("9140100267");
    expect(result.byField.phone!.confidence).toBeGreaterThan(0.8);
  });

  it("extracts natural phone phrases", () => {
    const result = extractLeadEntities("My WhatsApp number is 9140100267");
    expect(result.byField.phone?.value).toContain("9140100267");
  });

  it("extracts email and company", () => {
    const result = extractLeadEntities(
      "I'm from Infosys and you can email me at rahul@gmail.com"
    );
    expect(result.byField.email?.value).toBe("rahul@gmail.com");
    expect(result.byField.company?.value.toLowerCase()).toContain("infosys");
  });

  it("extracts name phrases", () => {
    const result = extractLeadEntities("My name is Rahul");
    expect(result.byField.name?.value).toBe("Rahul");
  });
});

describe("classifyTurn", () => {
  it("classifies phone-only as lead_answer without RAG", () => {
    const text = "9140100267";
    const extraction = extractLeadEntities(text);
    const result = classifyTurn({
      text,
      extraction,
      pending: pending("phone"),
    });
    expect(result.kind).toBe("lead_answer");
    expect(result.needRag).toBe(false);
    expect(result.answeredPending).toBe(true);
  });

  it("classifies mixed phone + pricing question", () => {
    const text = "My number is 9140100267. What is your pricing?";
    const extraction = extractLeadEntities(text);
    const result = classifyTurn({
      text,
      extraction,
      pending: pending("phone"),
    });
    expect(result.kind).toBe("mixed");
    expect(result.needRag).toBe(true);
    expect(result.residualQuestion?.toLowerCase()).toContain("pricing");
  });

  it("classifies clarification without RAG", () => {
    const text = "Why do you need my company?";
    const extraction = extractLeadEntities(text);
    const result = classifyTurn({
      text,
      extraction,
      pending: pending("company"),
    });
    expect(result.kind).toBe("clarification");
    expect(result.needRag).toBe(false);
  });

  it("classifies thanks as general", () => {
    const text = "Thanks";
    const extraction = extractLeadEntities(text);
    const result = classifyTurn({
      text,
      extraction,
      pending: null,
    });
    expect(result.kind).toBe("general");
    expect(result.needRag).toBe(false);
  });

  it("classifies a natural thank-you acknowledgement without swallowing a question", () => {
    const acknowledgement = "Thanks for the explanation!";
    const acknowledgementResult = classifyTurn({
      text: acknowledgement,
      extraction: extractLeadEntities(acknowledgement),
      pending: null,
    });
    expect(acknowledgementResult.kind).toBe("general");
    expect(acknowledgementResult.needRag).toBe(false);

    const followUp = "Thanks, can you tell me about pricing?";
    const followUpResult = classifyTurn({
      text: followUp,
      extraction: extractLeadEntities(followUp),
      pending: null,
    });
    expect(followUpResult.kind).toBe("new_question");
    expect(followUpResult.needRag).toBe(true);
  });

  it("classifies pricing as new_question needing RAG", () => {
    const text = "What is your pricing?";
    const extraction = extractLeadEntities(text);
    const result = classifyTurn({
      text,
      extraction,
      pending: null,
    });
    expect(result.kind).toBe("new_question");
    expect(result.needRag).toBe(true);
  });

  it("marks pending ignored when user asks unrelated question", () => {
    const text = "Tell me about your features";
    const extraction = extractLeadEntities(text);
    const result = classifyTurn({
      text,
      extraction,
      pending: pending("phone"),
    });
    expect(result.kind).toBe("new_question");
    expect(result.ignoredPending).toBe(true);
    expect(result.answeredPending).toBe(false);
  });
});
