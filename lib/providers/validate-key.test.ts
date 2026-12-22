import { describe, expect, it, vi } from "vitest";

import { validateProviderKey } from "@/lib/providers/validate-key";

function deps() {
  return {
    validateGeminiEmbedding: vi.fn().mockResolvedValue([]),
    validateGeminiChat: vi.fn().mockResolvedValue(undefined),
    validateOpenAIEmbedding: vi.fn().mockResolvedValue([]),
    validateOpenAIChat: vi.fn().mockResolvedValue(undefined),
    validateFirecrawl: vi.fn().mockResolvedValue(undefined),
  };
}

describe("validateProviderKey", () => {
  it("requires both Gemini embedding and chat validation", async () => {
    const validators = deps();
    await validateProviderKey("gemini", "key", validators);
    expect(validators.validateGeminiEmbedding).toHaveBeenCalledOnce();
    expect(validators.validateGeminiChat).toHaveBeenCalledOnce();
    expect(validators.validateFirecrawl).not.toHaveBeenCalled();
  });

  it("does not accept Gemini when either capability fails", async () => {
    const validators = deps();
    validators.validateGeminiChat.mockRejectedValue(new Error("invalid key"));
    await expect(validateProviderKey("gemini", "key", validators)).rejects.toThrow(
      "invalid key"
    );
  });

  it("checks an OpenAI key with OpenAI only", async () => {
    const validators = deps();
    await validateProviderKey("openai", "sk-test", validators);
    expect(validators.validateOpenAIEmbedding).toHaveBeenCalledOnce();
    expect(validators.validateOpenAIChat).toHaveBeenCalledOnce();
    expect(validators.validateGeminiChat).not.toHaveBeenCalled();
  });

  it("rejects a key pasted under the wrong provider", async () => {
    await expect(validateProviderKey("openai", "AIza-test", deps())).rejects.toThrow("sk-");
    await expect(validateProviderKey("gemini", "sk-test", deps())).rejects.toThrow("OpenAI key");
  });
});
