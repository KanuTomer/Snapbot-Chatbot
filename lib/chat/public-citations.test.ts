import { afterEach, describe, expect, it, vi } from "vitest";

import {
  sanitizePublicCitationUrl,
  toLegacyPublicChatCitations,
  toPublicChatCitations,
} from "@/lib/chat/public-citations";
import type { ChatCitation } from "@/types";

function citation(index: number, pageUrl: string): ChatCitation {
  return {
    index,
    pageTitle: `Page ${index}`,
    pageUrl,
    chunkId: `private-chunk-${index}`,
    similarity: 0.9,
  };
}

describe("public citation sanitization", () => {
  it("allows only credential-free HTTP(S) URLs and removes fragments", () => {
    expect(sanitizePublicCitationUrl("https://example.com/docs?q=chat#secret")).toBe(
      "https://example.com/docs?q=chat",
    );
    expect(sanitizePublicCitationUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizePublicCitationUrl("data:text/html,test")).toBeNull();
    expect(sanitizePublicCitationUrl("https://user:pass@example.com/private")).toBeNull();
    expect(sanitizePublicCitationUrl("kb-uploads/private.pdf")).toBeNull();
    expect(sanitizePublicCitationUrl("http://127.0.0.1/admin")).toBeNull();
    expect(sanitizePublicCitationUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(sanitizePublicCitationUrl("http://[::1]/admin")).toBeNull();
  });

  it("removes internal retrieval fields, de-duplicates, and caps the public DTO", () => {
    const result = toPublicChatCitations([
      citation(1, "https://example.com/one"),
      citation(2, "https://example.com/one"),
      citation(3, "javascript:alert(1)"),
      citation(4, "https://example.com/two"),
      citation(5, "https://example.com/three"),
      citation(6, "https://example.com/four"),
    ]);

    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({
      index: 1,
      pageTitle: "Page 1",
      pageUrl: "https://example.com/one",
    });
    expect(result[0]).not.toHaveProperty("chunkId");
    expect(result[0]).not.toHaveProperty("similarity");
  });

  it("retains the JSON shape but replaces chunk UUIDs with opaque tokens", () => {
    vi.stubEnv(
      "ENCRYPTION_SECRET",
      "a-strong-test-secret-that-is-at-least-thirty-two-characters-long"
    );
    const result = toLegacyPublicChatCitations([
      citation(1, "https://example.com/one"),
    ]);
    expect(result[0].chunkId).toMatch(/^src_[A-Za-z0-9_-]{24}$/);
    expect(result[0].chunkId).not.toContain("private-chunk");
    expect(result[0].similarity).toBe(0.9);
  });

  afterEach(() => vi.unstubAllEnvs());
});
