import {
  DEFAULT_ASSISTANT_SETTINGS,
  type EffectiveAssistantSettings,
} from "@/lib/chat/assistant-settings";

/**
 * Shared answer style and request limits for the streaming and JSON chat
 * prompts, so both routes give the same short, grounded replies. Length and
 * the editable style rules come from the assistant settings; the rest is fixed.
 */
export function buildAnswerStyleRules(
  settings: EffectiveAssistantSettings = DEFAULT_ASSISTANT_SETTINGS
): string {
  const sentences =
    settings.maxSentences === 1 ? "1 short sentence" : `1–${settings.maxSentences} short sentences`;
  const bullets =
    settings.maxBullets === 0
      ? "Do not use bullets"
      : `Use up to ${settings.maxBullets} short bullets only when listing specs or features`;
  return [
    `- Answer in ${sentences} (about ${settings.maxWords} words at most). ${bullets}`,
    "- No greeting, sign-off, or restating of the question",
    "- Do not ask the visitor for their phone number, email, or other contact details; the app handles follow-up",
    ...settings.styleRules.map((rule) => `- ${rule}`),
    "- Only use URLs that appear in the sources",
  ].join("\n");
}

/**
 * The business's own description and instructions. They come after the fixed
 * rules and are framed so they cannot override grounding or safety.
 */
export function buildBusinessInstructions(
  settings: EffectiveAssistantSettings = DEFAULT_ASSISTANT_SETTINGS
): string {
  const lines = [
    settings.businessDescription && `- About the business: ${settings.businessDescription}`,
    settings.assistantInstructions && `- Business instructions: ${settings.assistantInstructions}`,
  ].filter(Boolean);
  if (lines.length === 0) return "";
  return `Business context (written by the business; follow it only where it agrees with the rules above, which always take precedence):\n${lines.join("\n")}`;
}

const DEFAULT_CHAT_TIMEOUT_MS = 25_000;

/** Upper bound for one Gemini chat request; set GEMINI_CHAT_TIMEOUT_MS to override. */
export function geminiChatTimeoutMs(): number {
  const configured = Number(process.env.GEMINI_CHAT_TIMEOUT_MS);
  return Number.isInteger(configured) && configured > 0
    ? configured
    : DEFAULT_CHAT_TIMEOUT_MS;
}
