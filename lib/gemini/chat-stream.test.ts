import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContentStream = vi.hoisted(() => vi.fn());

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContentStream };
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));

import {
  parseStreamControlHeader,
  streamChatAnswer,
} from "@/lib/gemini/chat-stream";

describe("parseStreamControlHeader", () => {
  it("parses answer metadata and filters invalid citations", () => {
    expect(
      parseStreamControlHeader(
        "STATUS: ANSWER\nCITATIONS: 2, 1, 2, 8\n\nHello",
        3
      )
    ).toEqual({ canAnswer: true, citationIndices: [2, 1], body: "Hello" });
  });

  it("suppresses citations for no-answer responses", () => {
    expect(
      parseStreamControlHeader("STATUS: NO_ANSWER\r\nCITATIONS:\r\n\r\n", 3)
    ).toEqual({ canAnswer: false, citationIndices: [], body: "" });
  });

  it("waits for the complete prefix", () => {
    expect(parseStreamControlHeader("STATUS: ANSWER\nCITATIONS: 1", 1)).toBeNull();
  });

  it("accepts a header followed by a single newline instead of a blank line", () => {
    expect(parseStreamControlHeader("STATUS: ANSWER\nCITATIONS: 1\nHello there", 1)).toEqual({
      canAnswer: true,
      citationIndices: [1],
      body: "Hello there",
    });
  });
});

describe("streamChatAnswer control header at stream end", () => {
  beforeEach(() => generateContentStream.mockReset());

  it("treats a bare no-answer header as a no-answer instead of failing", async () => {
    async function* providerChunks() {
      yield { text: "STATUS: NO_ANSWER\nCITATIONS:" };
    }
    generateContentStream.mockResolvedValue(providerChunks());

    const parts = [];
    for await (const part of streamChatAnswer(
      "What is the on-road price?",
      [
        {
          id: "chunk-1",
          content: "Source content",
          chunkIndex: 0,
          pageTitle: "Docs",
          pageUrl: "https://example.com/docs",
          importedPageId: "page-1",
          importJobId: "import-1",
          similarity: 0.9,
        },
      ],
      "gemini-3.1-flash-lite",
      "en",
      "test-api-key"
    )) {
      parts.push(part);
    }

    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ type: "done", canAnswer: false, fullText: "" });
    expect(parts[0]).toMatchObject({ metrics: { noAnswerBodyChars: 0 } });
  });

  it("reports the length of a body written after a no-answer header without showing it", async () => {
    async function* providerChunks() {
      yield { text: "STATUS: NO_ANSWER\nCITATIONS:\n\nThe Dost+ XL " };
      yield { text: "runs on diesel.  " };
    }
    generateContentStream.mockResolvedValue(providerChunks());

    const parts = [];
    for await (const part of streamChatAnswer(
      "Compare the two",
      [
        {
          id: "chunk-1",
          content: "Source content",
          chunkIndex: 0,
          pageTitle: "Docs",
          pageUrl: "https://example.com/docs",
          importedPageId: "page-1",
          importJobId: "import-1",
          similarity: 0.9,
        },
      ],
      "gemini-3.1-flash-lite",
      "en",
      "test-api-key"
    )) {
      parts.push(part);
    }

    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({
      type: "done",
      canAnswer: false,
      fullText: "",
      metrics: { noAnswerBodyChars: "The Dost+ XL runs on diesel.".length },
    });
  });
});

describe("streamChatAnswer", () => {
  beforeEach(() => generateContentStream.mockReset());

  it("keeps multiline delta concatenation byte-for-byte equal to fullText", async () => {
    async function* providerChunks() {
      yield { text: "STATUS: ANSWER\nCITATIONS: 1\n\nFirst line\n" };
      yield { text: "\nSecond line\n- item" };
      yield { text: " two   " };
    }
    generateContentStream.mockResolvedValue(providerChunks());

    const deltas: string[] = [];
    let fullText = "";
    for await (const part of streamChatAnswer(
      "Question",
      [
        {
          id: "chunk-1",
          content: "Source content",
          chunkIndex: 0,
          pageTitle: "Docs",
          pageUrl: "https://example.com/docs",
          importedPageId: "page-1",
          importJobId: "import-1",
          similarity: 0.9,
        },
      ],
      "gemini-3.1-flash-lite",
      "en",
      "test-api-key"
    )) {
      if (part.type === "delta") deltas.push(part.text);
      else fullText = part.fullText;
    }

    expect(deltas.join("")).toBe("First line\n\nSecond line\n- item two");
    expect(deltas.join("")).toBe(fullText);
  });

  it("caps output, sets a timeout, asks for short answers, and reports provider metrics", async () => {
    async function* providerChunks() {
      yield {
        text: "STATUS: ANSWER\nCITATIONS: 1\n\nShort answer.",
        usageMetadata: {
          promptTokenCount: 900,
          candidatesTokenCount: 12,
          thoughtsTokenCount: 3,
        },
        candidates: [{ finishReason: "STOP" }],
      };
    }
    generateContentStream.mockResolvedValue(providerChunks());

    let metrics: unknown;
    for await (const part of streamChatAnswer(
      "Question",
      [
        {
          id: "chunk-1",
          content: "Source content",
          chunkIndex: 0,
          pageTitle: "Docs",
          pageUrl: "https://example.com/docs",
          importedPageId: "page-1",
          importJobId: "import-1",
          similarity: 0.9,
        },
      ],
      "gemini-3.1-flash-lite",
      "en",
      "test-api-key"
    )) {
      if (part.type === "done") metrics = part.metrics;
    }

    const request = generateContentStream.mock.calls.at(-1)?.[0] as {
      model: string;
      contents: string;
      config: Record<string, unknown>;
    };
    expect(request).toMatchObject({
      model: "gemini-3.1-flash-lite",
      config: {
        maxOutputTokens: 400,
        thinkingConfig: { thinkingLevel: "MINIMAL" },
        httpOptions: { timeout: 25_000 },
      },
    });

    const prompt = request.contents;
    expect(prompt).toContain("1–3 short sentences");
    expect(prompt).not.toContain("2–6 short paragraphs");
    expect(prompt).toContain("recommend only options whose figures in the sources meet it");
    expect(prompt).toContain("suggest the closest alternative from the sources");

    expect(metrics).toMatchObject({
      chunks: 1,
      promptTokens: 900,
      outputTokens: 12,
      thoughtTokens: 3,
      finishReason: "STOP",
    });
    expect((metrics as { firstChunkMs?: number }).firstChunkMs).toEqual(expect.any(Number));
  });
});
