import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContentStream = vi.hoisted(() => vi.fn());

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContentStream };
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));

import { resolveAssistantSettings } from "@/lib/chat/assistant-settings";
import { streamChatAnswer } from "@/lib/gemini/chat-stream";
import {
  DEFAULT_PERSONA,
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  EMPTY_ORG_ASSISTANT_SETTINGS,
} from "@/lib/validations/assistant-settings";
import type { RetrievalResult } from "@/types";

const CHUNK: RetrievalResult = {
  id: "chunk-1",
  content: "The i6 carries 2567 kg.",
  chunkIndex: 0,
  pageTitle: "i6",
  pageUrl: "https://example.com/i6",
  importedPageId: "page-1",
  importJobId: "import-1",
  similarity: 0.9,
};

async function promptFor(settings?: ReturnType<typeof resolveAssistantSettings>): Promise<string> {
  async function* chunks() {
    yield { text: "STATUS: ANSWER\nCITATIONS: 1\n\n2567 kg." };
  }
  generateContentStream.mockResolvedValue(chunks());
  for await (const part of streamChatAnswer(
    "Payload?",
    [CHUNK],
    "gemini-3.1-flash-lite",
    "en",
    "test-key",
    undefined,
    settings
  )) {
    void part;
  }
  return (generateContentStream.mock.calls.at(-1)?.[0] as { contents: string }).contents;
}

describe("persona in the chat prompt", () => {
  beforeEach(() => generateContentStream.mockReset());

  it("opens with today's persona by default", async () => {
    const prompt = await promptFor();
    expect(prompt.startsWith(`${DEFAULT_PERSONA}\n\nThe user's language is English (en).`)).toBe(true);
  });

  it("puts the org's persona first and keeps the fixed rules after it", async () => {
    const prompt = await promptFor(
      resolveAssistantSettings(
        { ...DEFAULT_PLATFORM_ASSISTANT_SETTINGS, persona: "Admin persona." },
        { ...EMPTY_ORG_ASSISTANT_SETTINGS, persona: "You are Acme Motors' assistant." }
      )
    );
    expect(prompt.startsWith("You are Acme Motors' assistant.\n\n")).toBe(true);
    expect(prompt).not.toContain("Admin persona.");
    expect(prompt.indexOf("- Only use information from the sources below")).toBeGreaterThan(0);
  });
});
