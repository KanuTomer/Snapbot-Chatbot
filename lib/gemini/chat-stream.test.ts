import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContentStream = vi.hoisted(() => vi.fn());

vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContentStream };
    }
  },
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
});

describe("streamChatAnswer", () => {
  beforeEach(() => generateContentStream.mockReset());

  it("keeps multiline delta concatenation byte-for-byte equal to fullText", async () => {
    async function* providerChunks() {
      yield { text: () => "STATUS: ANSWER\nCITATIONS: 1\n\nFirst line\n" };
      yield { text: () => "\nSecond line\n- item" };
      yield { text: () => " two   " };
    }
    generateContentStream.mockResolvedValue({ stream: providerChunks() });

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
      "gemini-3.5-flash-lite",
      "en",
      "test-api-key"
    )) {
      if (part.type === "delta") deltas.push(part.text);
      else fullText = part.fullText;
    }

    expect(deltas.join("")).toBe("First line\n\nSecond line\n- item two");
    expect(deltas.join("")).toBe(fullText);
  });
});
