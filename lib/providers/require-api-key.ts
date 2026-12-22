export function requireProvidedApiKey(
  apiKey: string | undefined,
  message: string
): string {
  if (!apiKey?.trim()) {
    throw new Error(message);
  }
  return apiKey;
}

export const AI_KEY_REQUIRED =
  "An AI provider key is required. Add an OpenAI or Gemini API key in Admin → AI and keys.";

export const FIRECRAWL_KEY_REQUIRED =
  "Firecrawl API key is not configured. Add an active key in Admin → AI and keys.";
