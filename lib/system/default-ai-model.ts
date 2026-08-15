import { getSystemSetting } from "@/lib/billing/usage";

export const FALLBACK_MODEL = "gemini-3.5-flash-lite";

export const CHAT_MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9.-]*$/;

export function isValidChatModelId(value: string): boolean {
  return value.length > 0 && CHAT_MODEL_ID_PATTERN.test(value);
}

function normalizeModel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/"/g, "").trim();
  return isValidChatModelId(trimmed) ? trimmed : null;
}

export async function getDefaultChatModel(): Promise<string> {
  const raw = await getSystemSetting<unknown>("default_ai_model", null);
  return normalizeModel(raw) ?? FALLBACK_MODEL;
}

export function resolveChatModelId(value: unknown): string {
  return normalizeModel(value) ?? FALLBACK_MODEL;
}
