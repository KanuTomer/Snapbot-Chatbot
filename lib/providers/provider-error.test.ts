import { describe, expect, it } from "vitest";

import {
  ProviderError,
  isProviderError,
  wrapProviderError,
} from "@/lib/providers/provider-error";

describe("provider-error", () => {
  it("identifies ProviderError instances", () => {
    const error = new ProviderError("gemini", "chat", new Error("Rate limit"));
    expect(isProviderError(error)).toBe(true);
    expect(isProviderError(new Error("other"))).toBe(false);
  });

  it("wraps unknown errors as ProviderError", () => {
    const wrapped = wrapProviderError("firecrawl", "crawl", new Error("Timeout"));
    expect(wrapped).toBeInstanceOf(ProviderError);
    expect(wrapped.provider).toBe("firecrawl");
    expect(wrapped.operation).toBe("crawl");
    expect(wrapped.message).toBe("Timeout");
  });

  it("does not double-wrap ProviderError", () => {
    const original = new ProviderError("gemini", "embedding", "Quota exceeded");
    expect(wrapProviderError("gemini", "embedding", original)).toBe(original);
  });
});
