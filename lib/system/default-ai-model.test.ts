import { describe, expect, it } from "vitest";

import {
  FALLBACK_MODEL,
  isValidChatModelId,
  resolveChatModelId,
} from "@/lib/system/default-ai-model";

describe("resolveChatModelId", () => {
  it("returns valid chat model ids", () => {
    expect(resolveChatModelId("gemini-3.5-flash-lite")).toBe(
      "gemini-3.5-flash-lite"
    );
    expect(resolveChatModelId("gemini-2.0-flash")).toBe("gemini-2.0-flash");
  });

  it("falls back for invalid or empty values", () => {
    expect(resolveChatModelId("INVALID MODEL")).toBe(FALLBACK_MODEL);
    expect(resolveChatModelId(null)).toBe(FALLBACK_MODEL);
    expect(resolveChatModelId('""')).toBe(FALLBACK_MODEL);
  });
});

describe("isValidChatModelId", () => {
  it("accepts safe gemini model ids", () => {
    expect(isValidChatModelId("gemini-3.5-flash-lite")).toBe(true);
    expect(isValidChatModelId("gemini-2.5-pro")).toBe(true);
  });

  it("rejects unsafe values", () => {
    expect(isValidChatModelId("")).toBe(false);
    expect(isValidChatModelId("Gemini-Flash")).toBe(false);
    expect(isValidChatModelId("../escape")).toBe(false);
  });
});
