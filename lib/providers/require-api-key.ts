export function requireProvidedApiKey(
  apiKey: string | undefined,
  message: string
): string {
  if (!apiKey?.trim()) {
    throw new Error(message);
  }
  return apiKey;
}

export const GEMINI_KEY_REQUIRED =
  "Gemini API key is required. Configure a platform key in Admin → Provider Keys, or add your key in Settings → API Keys (BYOK plans).";

export const FIRECRAWL_KEY_REQUIRED =
  "Firecrawl API key is not configured. Add an active key in Admin → Provider Keys.";
