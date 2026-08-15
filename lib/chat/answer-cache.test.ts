import { describe, expect, it } from "vitest";

import {
  answerCacheKey,
  answerQuestionHash,
} from "@/lib/chat/answer-cache";

describe("answerQuestionHash", () => {
  it("normalizes whitespace and case for stable hashes", () => {
    expect(answerQuestionHash("What is pricing?")).toBe(
      answerQuestionHash("  what   is   pricing?  ")
    );
  });
});

describe("answerCacheKey", () => {
  it("differs by org", () => {
    expect(answerCacheKey("org1", "hello")).not.toBe(
      answerCacheKey("org2", "hello")
    );
  });
});
