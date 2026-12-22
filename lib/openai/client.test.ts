import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateFaqsFromContent } from "@/lib/gemini/client";
import { streamChatAnswer, type ChatStreamPart } from "@/lib/gemini/chat-stream";
import { embedText } from "@/lib/gemini/embeddings";
import { clearOpenAIModelMemory, createOpenAIClient, isOpenAICredential } from "@/lib/openai/client";
import type { RetrievalResult } from "@/types";

const KEY = "sk-test";
const fetchMock = vi.fn();

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const rejectsEffort = () =>
  json({ error: { message: "Unsupported value", param: "reasoning_effort" } }, 400);
const completion = (content: string) =>
  json({
    choices: [{ message: { content }, finish_reason: "stop" }],
    usage: {
      prompt_tokens: 10,
      completion_tokens: 8,
      completion_tokens_details: { reasoning_tokens: 3 },
    },
  });

/** A streamed reply, cut into network chunks that ignore line and character boundaries. */
function sse(events: unknown[], size = 7): Response {
  const text = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
        controller.close();
      },
    })
  );
}

const sentBody = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body);
const chunk = {
  id: "c1",
  content: "Open 10 to 7.",
  pageTitle: "Hours",
  pageUrl: "https://example.com",
} as RetrievalResult;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  clearOpenAIModelMemory();
});

describe("isOpenAICredential", () => {
  it("recognises OpenAI keys only", () => {
    expect(isOpenAICredential(" sk-proj-abc ")).toBe(true);
    expect(isOpenAICredential("AIzaSy-test")).toBe(false);
    expect(isOpenAICredential('{"type":"service_account"}')).toBe(false);
  });
});

describe("chat completions", () => {
  it("maps the request, and separates reasoning tokens from output", async () => {
    fetchMock.mockResolvedValueOnce(completion("OK"));
    const result = await createOpenAIClient(KEY).models.generateContent({
      model: "gpt-6-luna",
      contents: "Return JSON",
      config: { responseMimeType: "application/json", maxOutputTokens: 400 },
    });

    expect(sentBody(0)).toEqual({
      model: "gpt-6-luna",
      messages: [{ role: "user", content: "Return JSON" }],
      reasoning_effort: "none",
      max_completion_tokens: 400,
      response_format: { type: "json_object" },
    });
    expect(result.text).toBe("OK");
    expect(result.usageMetadata).toEqual({
      promptTokenCount: 10,
      candidatesTokenCount: 5,
      thoughtsTokenCount: 3,
    });
  });

  it("finds the lowest reasoning effort a model accepts, then remembers it", async () => {
    fetchMock
      .mockResolvedValueOnce(rejectsEffort())
      .mockResolvedValueOnce(rejectsEffort())
      .mockImplementation(async () => completion("OK"));
    const { models } = createOpenAIClient(KEY);
    const request = { model: "gpt-6.2-sol", contents: "Hi", config: { maxOutputTokens: 400 } };

    await models.generateContent(request);
    await models.generateContent(request);

    expect([0, 1, 2, 3].map((call) => sentBody(call).reasoning_effort)).toEqual([
      "none",
      "minimal",
      "low",
      "low",
    ]);
    // Hidden reasoning must not use up the visible answer's budget.
    expect(sentBody(3).max_completion_tokens).toBe(2400);
  });

  it("does not retry other errors, and never puts the key in them", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { message: "Incorrect API key" } }, 401));
    const error = await createOpenAIClient(KEY)
      .models.generateContent({ model: "gpt-6-luna", contents: "Hi" })
      .catch((caught: Error) => caught);

    expect(String(error)).toContain("401");
    expect(String(error)).not.toContain(KEY);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("the app's features on an OpenAI key", () => {
  async function collect(response: Response) {
    fetchMock.mockResolvedValueOnce(response);
    const parts: ChatStreamPart[] = [];
    for await (const part of streamChatAnswer("When?", [chunk], "gpt-6-luna", "hi", KEY)) {
      parts.push(part);
    }
    return parts;
  }

  it("streams an answer, keeping split Hindi characters whole", async () => {
    const parts = await collect(
      sse([
        { choices: [{ delta: { role: "assistant", content: "" } }] },
        { choices: [{ delta: { content: "STATUS: ANSWER\nCITATIONS: 1\n\n" } }] },
        { choices: [{ delta: { content: "सुबह 10 " } }] },
        { choices: [{ delta: { content: "से 7 बजे" } }] },
        { choices: [{ delta: {}, finish_reason: "stop" }] },
        { choices: [], usage: { prompt_tokens: 50, completion_tokens: 12 } },
      ])
    );

    const text = parts.flatMap((part) => (part.type === "delta" ? [part.text] : [])).join("");
    expect(text).toBe("सुबह 10 से 7 बजे");
    expect(parts.at(-1)).toMatchObject({
      type: "done",
      canAnswer: true,
      citationIndices: [1],
      metrics: { promptTokens: 50, outputTokens: 12, finishReason: "stop" },
    });
    expect(sentBody(0)).toMatchObject({ stream: true, stream_options: { include_usage: true } });
  });

  it("reports an error sent mid-stream as an OpenAI failure", async () => {
    await expect(collect(sse([{ error: { message: "overloaded" } }]))).rejects.toMatchObject({
      name: "ProviderError",
      provider: "openai",
    });
  });

  it("accepts an FAQ list wrapped in an object", async () => {
    fetchMock.mockResolvedValueOnce(
      completion(JSON.stringify({ faqs: [{ question: "When?", answer: "10 to 7." }] }))
    );
    expect(await generateFaqsFromContent("Hours", 5, KEY, "gpt-6-luna")).toEqual([
      { question: "When?", answer: "10 to 7." },
    ]);
    // Asked for a bare list, OpenAI's JSON mode returns only the first item.
    expect(sentBody(0).messages[0].content).toContain('"faqs": [');
  });

  it("asks for embeddings that fit the database column", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ data: [{ embedding: Array(768).fill(1) }], usage: { prompt_tokens: 2 } })
    );
    expect(await embedText("Hours", "query", KEY)).toHaveLength(768);
    expect(sentBody(0)).toEqual({ model: "text-embedding-3-large", input: "Hours", dimensions: 768 });
  });
});
