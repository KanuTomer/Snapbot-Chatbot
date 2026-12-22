import { describe, expect, it } from "vitest";

import { faqTargetCount } from "@/lib/gemini/client";

describe("faqTargetCount", () => {
  it("asks for only a few FAQs from a single short page", () => {
    expect(faqTargetCount(959, 50)).toBe(3);
  });

  it("grows with the amount of content", () => {
    expect(faqTargetCount(10_000, 50)).toBe(20);
  });

  it("never asks for more than the maximum", () => {
    expect(faqTargetCount(120_000, 50)).toBe(50);
  });
});
