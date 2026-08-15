import { describe, expect, it } from "vitest";

import {
  normalizeGeminiModelId,
  parseGeminiModelsResponse,
} from "@/lib/gemini/list-models";

describe("normalizeGeminiModelId", () => {
  it("strips models/ prefix", () => {
    expect(normalizeGeminiModelId("models/gemini-3.5-flash-lite")).toBe(
      "gemini-3.5-flash-lite"
    );
    expect(normalizeGeminiModelId("gemini-3.5-flash-lite")).toBe(
      "gemini-3.5-flash-lite"
    );
  });
});

describe("parseGeminiModelsResponse", () => {
  it("filters to generateContent models and maps display names", () => {
    const models = parseGeminiModelsResponse({
      models: [
        {
          name: "models/gemini-3.5-flash-lite",
          displayName: "Gemini 3.5 Flash-Lite",
          supportedGenerationMethods: ["generateContent", "countTokens"],
        },
        {
          name: "models/embedding-001",
          displayName: "Embedding 001",
          supportedGenerationMethods: ["embedContent"],
        },
        {
          name: "models/gemini-3.6-flash",
          supportedGenerationMethods: ["generateContent"],
        },
      ],
    });

    expect(models).toEqual([
      {
        id: "gemini-3.5-flash-lite",
        displayName: "Gemini 3.5 Flash-Lite",
      },
      {
        id: "gemini-3.6-flash",
        displayName: "gemini-3.6-flash",
      },
    ]);
  });

  it("returns empty array when models missing", () => {
    expect(parseGeminiModelsResponse({})).toEqual([]);
  });
});
