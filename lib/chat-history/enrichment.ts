import type { ChatResponse } from "@/types";

export type SentimentSnapshot = "positive" | "neutral" | "negative";

const POSITIVE =
  /\b(thanks|thank you|great|awesome|perfect|helpful|love|excellent|good)\b/i;
const NEGATIVE =
  /\b(bad|terrible|awful|hate|useless|angry|frustrated|worst|stupid|broken)\b/i;
const BUY_INTENT =
  /\b(price|pricing|buy|purchase|demo|quote|cost|plan|subscribe|contact|call|email)\b/i;
const SUPPORT_INTENT =
  /\b(help|issue|problem|error|bug|not working|support|fix)\b/i;

export function deriveIntent(
  question: string,
  response: ChatResponse
): string {
  if (response.kind === "no_answer") return "unanswered";
  if (response.kind === "service_unavailable") return "service_error";
  if (BUY_INTENT.test(question)) return "sales";
  if (SUPPORT_INTENT.test(question)) return "support";
  if (response.kind === "answer") return "informational";
  return "general";
}

export function deriveSentiment(
  question: string,
  answer: string
): SentimentSnapshot {
  const text = `${question} ${answer}`;
  const pos = POSITIVE.test(text);
  const neg = NEGATIVE.test(text);
  if (pos && !neg) return "positive";
  if (neg && !pos) return "negative";
  return "neutral";
}

/**
 * Provisional turn-level score for immediate chat UI only.
 * Canonical marketing score lives in lead_score_results (worker).
 * Keep this intentionally conservative so it does not compete with AI scoring.
 */
export function deriveLeadScore(
  question: string,
  response: ChatResponse
): number {
  let score = 10;

  if (BUY_INTENT.test(question)) score += 15;
  if (/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.test(question)) score += 20;
  if (/\b(\+?\d[\d\s()-]{7,}\d)\b/.test(question)) score += 15;
  if (response.kind === "answer") score += 5;
  if (response.kind === "no_answer") score += 8;

  return Math.max(0, Math.min(40, score));
}
