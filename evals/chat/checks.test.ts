import { describe, expect, it } from "vitest";

import { answerBody, checkReply, countWords, validateBatches } from "./checks";
import { EXAMPLE_BATCHES } from "./scenarios/example";
import type { EvalReply } from "./types";

const reply = (overrides: Partial<EvalReply> = {}): EvalReply => ({
  text: "The Bada Dost i6 carries 2567 kg.",
  language: "en",
  kind: "answer",
  contactAsk: false,
  citations: 1,
  ...overrides,
});

describe("eval checks", () => {
  it("measures length without the appended contact ask", () => {
    const withAsk = reply({
      text: "Short answer.\n\nIf you'd like our sales team to call you with prices and availability, what's the best WhatsApp or mobile number to contact you on?",
      contactAsk: true,
    });
    expect(answerBody(withAsk)).toBe("Short answer.");
    expect(countWords(answerBody(withAsk))).toBe(2);
  });

  it("reports each failed expectation", () => {
    const results = checkReply(reply({ language: "hinglish", contactAsk: true }), {
      language: "en",
      contactAsk: false,
      mustInclude: ["2567", /payload/i],
      mustNotInclude: [/lakh/i],
      citations: true,
      maxWords: 3,
    });
    const failed = results.filter((result) => !result.passed).map((result) => result.name);
    expect(failed).toEqual(["language", "length", "contact ask", "includes /payload/i"]);
  });

  it("matches figures regardless of digit grouping", () => {
    const results = checkReply(reply({ text: "Payload is 2,567 kg; price from 1,00,000." }), {
      mustInclude: ["2567", /100000/],
    });
    expect(results.every((result) => result.passed)).toBe(true);
  });

  it("keeps every example batch within the 3-message limit", () => {
    expect(validateBatches(EXAMPLE_BATCHES)).toEqual([]);
    expect(
      validateBatches([{ id: "X", title: "too long", turns: Array(4).fill({ user: "q", expect: {} }) }])
    ).toEqual(["batch X has 4 messages (max 3)"]);
  });
});
