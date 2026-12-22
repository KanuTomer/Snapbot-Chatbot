import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
const afterMock = vi.fn();

vi.mock("next/server", () => ({
  after: (task: () => unknown) => afterMock(task),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      expect(table).toBe("ai_usage_events");
      return { insert };
    },
  }),
}));

import { estimateTokens, readGeminiUsage, recordAiUsage, usageSourceForChat } from "./record";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("usage source", () => {
  beforeEach(() => {
    insert.mockReset();
    insert.mockResolvedValue({ error: null });
    afterMock.mockReset();
    afterMock.mockImplementation((task: () => unknown) => task());
  });

  it("treats dashboard chats as the Chat tester", () => {
    expect(usageSourceForChat({ source: "dashboard" })).toBe("tester");
    expect(usageSourceForChat({ source: "widget" })).toBe("widget");
    expect(usageSourceForChat({ source: "api" })).toBe("widget");
    expect(usageSourceForChat(undefined)).toBe("widget");
  });

  it.each([
    ["index_embedding", "system"],
    ["faq", "system"],
    ["chat", "widget"],
    ["qualification", "widget"],
  ] as const)("defaults %s to %s", async (kind, source) => {
    recordAiUsage({ orgId: "org", kind }, { model: "m" });
    await flush();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ kind, source }));
  });

  it("records the tester source it's given", async () => {
    recordAiUsage({ orgId: "org", kind: "chat", source: "tester" }, { model: "m" });
    await flush();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ source: "tester" }));
  });
});

describe("readGeminiUsage", () => {
  it("reads prompt, output and thinking token counts", () => {
    expect(
      readGeminiUsage("gemini-3.1-flash-lite", {
        usageMetadata: {
          promptTokenCount: 1200,
          candidatesTokenCount: 80,
          thoughtsTokenCount: 15,
        },
      })
    ).toEqual({
      model: "gemini-3.1-flash-lite",
      inputTokens: 1200,
      outputTokens: 80,
      thinkingTokens: 15,
    });
  });

  it("tolerates a response without usage metadata", () => {
    expect(readGeminiUsage("m", undefined)).toEqual({
      model: "m",
      inputTokens: undefined,
      outputTokens: undefined,
      thinkingTokens: undefined,
    });
  });
});

describe("estimateTokens", () => {
  it("estimates about four characters per token", () => {
    expect(estimateTokens("a".repeat(10))).toBe(3);
  });
});

describe("recordAiUsage", () => {
  beforeEach(() => {
    insert.mockReset().mockResolvedValue({ error: null });
    afterMock.mockReset().mockImplementation((task: () => unknown) => task());
  });

  it("does nothing without an organization tag", () => {
    recordAiUsage(undefined, { model: "m", inputTokens: 5 });
    expect(afterMock).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("inserts a usage row after the response", async () => {
    recordAiUsage(
      { orgId: "org-1", kind: "chat" },
      { model: "gemini-3.1-flash-lite", inputTokens: 1000.4, outputTokens: 50, thinkingTokens: -3 }
    );
    await flush();

    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith({
      organization_id: "org-1",
      kind: "chat",
      source: "widget",
      model: "gemini-3.1-flash-lite",
      input_tokens: 1000,
      output_tokens: 50,
      thinking_tokens: 0,
      tokens_estimated: false,
    });
  });

  it("records in the background outside a request scope", async () => {
    afterMock.mockImplementation(() => {
      throw new Error("after() called outside a request scope");
    });

    recordAiUsage(
      { orgId: "org-1", kind: "query_embedding" },
      { model: "gemini-embedding-001", inputTokens: 12, estimated: true }
    );
    await flush();

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "query_embedding", tokens_estimated: true })
    );
  });

  it("never throws when the insert fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    insert.mockRejectedValue(new Error("network down"));

    expect(() =>
      recordAiUsage({ orgId: "org-1", kind: "faq" }, { model: "m" })
    ).not.toThrow();
    await flush();

    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
