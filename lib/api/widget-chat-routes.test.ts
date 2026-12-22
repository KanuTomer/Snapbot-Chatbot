import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifyWidgetChatContext: vi.fn(),
  executeChatAnswer: vi.fn(),
  prepareWidgetChat: vi.fn(),
  completeChatRequest: vi.fn(),
  releaseChatRequest: vi.fn(),
  scheduleImmediatePostprocess: vi.fn(),
  classifyProviderFailure: vi.fn(),
  reportProviderError: vi.fn(),
  perfLog: vi.fn(),
}));

vi.mock("@/lib/api/widget-chat-security", () => ({
  WidgetChatSecurityError: class WidgetChatSecurityError extends Error {
    constructor(
      public readonly code: string,
      public readonly status: number
    ) {
      super(code);
    }
  },
  verifyWidgetChatContext: mocks.verifyWidgetChatContext,
}));
vi.mock("@/lib/chat/answer", () => ({
  executeChatAnswer: mocks.executeChatAnswer,
}));
vi.mock("@/lib/chat/runtime-context", () => ({
  ChatPreparationError: class ChatPreparationError extends Error {
    constructor(
      public readonly code: string,
      public readonly status: number,
      public readonly retryAfterSeconds?: number
    ) {
      super(code);
    }
  },
  prepareWidgetChat: mocks.prepareWidgetChat,
  completeChatRequest: mocks.completeChatRequest,
  releaseChatRequest: mocks.releaseChatRequest,
  scheduleImmediatePostprocess: mocks.scheduleImmediatePostprocess,
}));
vi.mock("@/lib/chat/request-perf", () => ({
  createChatRequestPerf: () => ({
    measure: async (_name: string, operation: () => unknown) => operation(),
    firstToken: vi.fn(),
    log: mocks.perfLog,
    snapshot: () => ({ totalMs: 12 }),
  }),
}));
vi.mock("@/lib/providers/provider-error", () => ({
  classifyProviderFailure: mocks.classifyProviderFailure,
}));
vi.mock("@/lib/providers/report-provider-error", () => ({
  reportProviderError: mocks.reportProviderError,
}));

import { POST as postWidgetChat } from "@/app/api/widget/chat/route";
import { POST as postWidgetChatStream } from "@/app/api/widget/chat/stream/route";

const runtime = {
  chatModel: "gemini-3.5-flash-lite",
  geminiApiKey: "server-only-key",
  knowledgeRevision: 1,
  conversationState: null,
  timings: {},
};

const execution = {
  response: {
    answer: "Public answer",
    citations: [],
    available: true,
    language: "en",
    kind: "answer",
  },
  settlementState: null,
  postprocess: {
    version: 1,
    orgId: "org-1",
    question: "Question",
    response: {
      answer: "Public answer",
      citations: [],
      available: true,
      language: "en",
      kind: "answer",
    },
    chunks: [],
  },
  timings: {},
};

function request(path: string, extraHeaders?: HeadersInit): Request {
  return new Request(`https://api.example${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Org-Id": "org-1",
      "X-Widget-Key": "widget-key",
      ...extraHeaders,
    },
    body: JSON.stringify({ question: "What is SnapBot?" }),
  });
}

describe("public widget chat response boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VERCEL_ENV", "production");
    mocks.verifyWidgetChatContext.mockReturnValue({
      origin: "https://customer.example",
      visitorId: null,
      sessionId: null,
      widgetKeyVersion: null,
      ipHash: "ip-hash",
      sessionHash: null,
      stateful: false,
    });
    mocks.prepareWidgetChat.mockResolvedValue(runtime);
    mocks.executeChatAnswer.mockResolvedValue(execution);
    mocks.completeChatRequest.mockResolvedValue(undefined);
    mocks.releaseChatRequest.mockResolvedValue(undefined);
    mocks.classifyProviderFailure.mockReturnValue(null);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("does not expose internal timing details from the public JSON response", async () => {
    const response = await postWidgetChat(request("/api/widget/chat"));
    const body = await response.json();

    expect(body).not.toHaveProperty("timing");
    expect(response.headers.has("Server-Timing")).toBe(false);
    expect(response.headers.has("X-Chat-Timing")).toBe(false);
    expect(response.headers.has("X-Chat-Cache")).toBe(false);
  });

  it("echoes CORS only for the origin verified during a prepared chat", async () => {
    const allowed = await postWidgetChat(
      request("/api/widget/chat", { Origin: "https://customer.example" }),
    );
    const rejected = await postWidgetChat(
      request("/api/widget/chat", { Origin: "https://attacker.example" }),
    );

    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://customer.example",
    );
    expect(rejected.headers.has("Access-Control-Allow-Origin")).toBe(false);
    expect(allowed.headers.get("Vary")).toBe("Origin");
  });

  it("keeps maintenance and provider problems generic", async () => {
    const { ChatPreparationError } = await import("@/lib/chat/runtime-context");
    mocks.prepareWidgetChat.mockRejectedValue(new ChatPreparationError("maintenance", 503));

    for (const response of [
      await postWidgetChat(request("/api/widget/chat")),
      await postWidgetChatStream(request("/api/widget/chat/stream")),
    ]) {
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "Chat is temporarily unavailable." });
    }
  });

  it("redacts unexpected preparation errors from the JSON response", async () => {
    const sensitive = "database failed with service_role=super-secret";
    mocks.prepareWidgetChat.mockRejectedValue(new Error(sensitive));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await postWidgetChat(request("/api/widget/chat"));
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(text).toContain("Chat is temporarily unavailable.");
    expect(text).not.toContain(sensitive);
    consoleError.mockRestore();
  });

  it("redacts stream failures after startup and releases the reservation", async () => {
    const sensitive = "provider stack included api_key=super-secret";
    mocks.executeChatAnswer.mockRejectedValue(new Error(sensitive));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await postWidgetChatStream(
      request("/api/widget/chat/stream")
    );
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toContain("event: error");
    expect(text).toContain("The chat service is temporarily unavailable.");
    expect(text).not.toContain(sensitive);
    expect(mocks.releaseChatRequest).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });
});
