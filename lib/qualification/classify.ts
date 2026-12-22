import type { ExtractionResult, LeadField } from "@/lib/qualification/extract";
import type { PendingIntent } from "@/lib/qualification/conversation-state";

export type TurnKind =
  | "lead_answer"
  | "mixed"
  | "new_question"
  | "general"
  | "greeting"
  | "clarification";

export type Classification = {
  kind: TurnKind;
  needRag: boolean;
  residualQuestion: string | null;
  answeredPending: boolean;
  ignoredPending: boolean;
};

const GENERAL_RE =
  /^(?:(?:thanks?|thank you|thx)(?:\s+(?:so much|very much|for\s+(?:the\s+|your\s+)?(?:explanation|help|answer|information|details|clarification)))?|ok|okay|sure|yes|yep|yeah|haan|han|ji|cool|great|nice|👍|🙏|ok done|done)[.!]*$/i;

// A greeting on its own ("hi", "hello ji", "नमस्ते"). A greeting followed by a
// question doesn't match, so it still goes to retrieval.
const GREETING_RE =
  /^(?:hi+|hey+|hello+|helo|hiya|namaste|namaskar|namaskaar|good\s+(?:morning|afternoon|evening)|नमस्ते|नमस्कार|हाय|हेलो|हैलो)(?:\s+(?:there|ji|sir|madam|team|all|everyone))?[\s.!,👋🙏]*$/iu;

const CLARIFICATION_RE =
  /\b(why (do )?you (need|ask|want)|kyun (chahiye|pooch)|why ask|why need)\b/i;

const QUESTION_RE =
  /\?|\b(what|how|why|when|where|which|who|tell me|can you|could you|price|pricing|cost|demo|feature|kya|kaise|kitna|batao|bataiye)\b/i;

function stripLeadPhrases(text: string, extraction: ExtractionResult): string {
  let residual = text;
  for (const item of extraction.fields) {
    residual = residual.replace(item.value, " ");
  }
  residual = residual
    .replace(
      /\b(my (whatsapp|phone|mobile|number|email|name|company)|i(?:'m| am) from|working at|call me(?: on)?|you can (?:email|call)|mera (number|naam|email)|number is|email is)\b/gi,
      " "
    )
    .replace(/[,\n|;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return residual;
}

function looksLikeQuestion(text: string): boolean {
  return QUESTION_RE.test(text);
}

function pendingSatisfied(
  pending: PendingIntent | null,
  extraction: ExtractionResult
): boolean {
  if (!pending?.field) return false;
  const hit = extraction.byField[pending.field as LeadField];
  if (!hit) return false;
  // Low-confidence bare tokens only count when they match the pending field
  if (hit.confidence < 0.5 && pending.field !== hit.field) return false;
  if (hit.confidence < 0.5 && !["company", "name"].includes(pending.field)) {
    return false;
  }
  return hit.confidence >= 0.45;
}

/**
 * Deterministic turn classifier. No LLM.
 */
export function classifyTurn(input: {
  text: string;
  extraction: ExtractionResult;
  pending: PendingIntent | null;
}): Classification {
  const text = input.text.trim();
  const answeredPending = pendingSatisfied(input.pending, input.extraction);
  const residual = stripLeadPhrases(text, input.extraction);
  const residualIsQuestion = residual.length > 0 && looksLikeQuestion(residual);

  if (CLARIFICATION_RE.test(text)) {
    return {
      kind: "clarification",
      needRag: false,
      residualQuestion: null,
      answeredPending: false,
      ignoredPending: Boolean(input.pending),
    };
  }

  if (GREETING_RE.test(text)) {
    return {
      kind: "greeting",
      needRag: false,
      residualQuestion: null,
      answeredPending: false,
      ignoredPending: Boolean(input.pending),
    };
  }

  if (GENERAL_RE.test(text)) {
    return {
      kind: "general",
      needRag: false,
      residualQuestion: null,
      answeredPending: false,
      ignoredPending: Boolean(input.pending),
    };
  }

  // Strong lead-only signals (phone/email only, or pending satisfied with no residual Q)
  const strongLeadOnly =
    (input.extraction.byField.phone || input.extraction.byField.email) &&
    !residualIsQuestion &&
    residual.length < 12;

  if (answeredPending && residualIsQuestion) {
    return {
      kind: "mixed",
      needRag: true,
      residualQuestion: residual,
      answeredPending: true,
      ignoredPending: false,
    };
  }

  if (answeredPending || strongLeadOnly) {
    return {
      kind: "lead_answer",
      needRag: false,
      residualQuestion: null,
      answeredPending: answeredPending || Boolean(strongLeadOnly),
      ignoredPending: false,
    };
  }

  // Pending company/name with short non-question reply
  if (
    input.pending &&
    ["company", "name", "budget", "timeline", "team_size"].includes(
      input.pending.field
    ) &&
    input.extraction.byField[input.pending.field as LeadField] &&
    !residualIsQuestion
  ) {
    return {
      kind: "lead_answer",
      needRag: false,
      residualQuestion: null,
      answeredPending: true,
      ignoredPending: false,
    };
  }

  if (input.extraction.fields.length > 0 && residualIsQuestion) {
    return {
      kind: "mixed",
      needRag: true,
      residualQuestion: residual,
      answeredPending: false,
      ignoredPending: Boolean(input.pending) && !answeredPending,
    };
  }

  if (input.pending && looksLikeQuestion(text) && !answeredPending) {
    return {
      kind: "new_question",
      needRag: true,
      residualQuestion: text,
      answeredPending: false,
      ignoredPending: true,
    };
  }

  if (looksLikeQuestion(text) || text.length > 20) {
    return {
      kind: "new_question",
      needRag: true,
      residualQuestion: text,
      answeredPending: false,
      ignoredPending: Boolean(input.pending),
    };
  }

  return {
    kind: "general",
    needRag: false,
    residualQuestion: null,
    answeredPending: false,
    ignoredPending: Boolean(input.pending),
  };
}
