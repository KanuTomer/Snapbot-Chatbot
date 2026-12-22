import {
  DEFAULT_ASSISTANT_SETTINGS,
  type EffectiveAssistantSettings,
} from "@/lib/chat/assistant-settings";
import type { ChatLanguage } from "@/lib/chat/language";
import {
  DEFAULT_REPLY_MESSAGES,
  type ReplyMessages,
} from "@/lib/chat/reply-messages";
import {
  parseConversationMemory,
  type ConversationMemory,
} from "@/lib/chat/conversation-memory";
import {
  DEFAULT_BUYING_INTENT_TERMS,
  matchesIntentTerms,
} from "@/lib/qualification/buying-intent";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";
import {
  isEmailContactAllowed,
  isPhoneContactAllowed,
} from "@/lib/qualification/contact-preference";
import type { LeadField } from "@/lib/qualification/extract";
import {
  buildPendingIntent,
  type ConversationState,
  type PendingIntent,
  setPendingIntent,
} from "@/lib/qualification/conversation-state";

export type ComposeFollowUpOptions = {
  question: string;
  kind: "answer" | "no_answer" | "service_unavailable" | "ack" | string;
  orgId: string;
  visitorId?: string | null;
  language?: ChatLanguage;
  state?: ConversationState | null;
  /** Current-chat memory; decides "not on the first answer" and "once per chat". */
  memory?: ConversationMemory | null;
  /** Let the caller combine this state change with the turn's other updates. */
  deferPersistence?: boolean;
  /** When true, skip appending a blended follow-up */
  suppressFollowUp?: boolean;
  isKnowledgeAnswer?: boolean;
  /** Contact-ask policy, field order and extra intent keywords; defaults to today's rules. */
  settings?: EffectiveAssistantSettings;
};

export type ComposedFollowUp = {
  text: string;
  pending: PendingIntent | null;
  /** True when a contact ask was appended this turn. */
  contactAsk: boolean;
};

type ContactField = Extract<LeadField, "phone" | "email">;

const ASK_KEYS: Record<
  ContactField,
  { opener: "askPhoneOpener" | "askEmailOpener"; question: "askPhoneQuestion" | "askEmailQuestion" }
> = {
  phone: { opener: "askPhoneOpener", question: "askPhoneQuestion" },
  email: { opener: "askEmailOpener", question: "askEmailQuestion" },
};

const REACH_BUSINESS =
  /\b(whats ?app|phone|number|contact|reach|call you|address|directions?|location|located|where is|timings?|hours)\b|संपर्क|पता/i;

/**
 * The visitor shows intent to buy, book, or get a price: the sitewide term
 * list (see buying-intent.ts) plus the org's extra keywords.
 */
export function hasBuyingIntent(
  question: string,
  extraKeywords: string[] = [],
  terms: string[] = DEFAULT_BUYING_INTENT_TERMS
): boolean {
  return matchesIntentTerms(question, extraKeywords.length ? [...terms, ...extraKeywords] : terms);
}

/** The visitor is asking how to reach or find the business, not offering their details. */
export function asksHowToReachBusiness(question: string): boolean {
  return REACH_BUSINESS.test(question) && !/\b(call me|call ?back)\b/i.test(question);
}

function nextContactField(
  state: ConversationState | null | undefined,
  order: ContactField[]
): ContactField | null {
  const preference = state?.contactPreference;
  if (preference?.noContact) return null;
  const profile = state?.profile;
  for (const field of order) {
    if (field === "phone" && isPhoneContactAllowed(preference) && !profile?.phone) return "phone";
    if (field === "email" && isEmailContactAllowed(preference) && !profile?.email) return "email";
  }
  return null;
}

/**
 * Contact is requested only when the org's policy allows it (by default, when
 * the visitor shows buying intent), by default never on the first answer of a
 * chat and at most once per chat, and never after they skipped an earlier
 * request or just asked how to reach the business.
 */
function contactAskField(options: ComposeFollowUpOptions): ContactField | null {
  const settings = options.settings ?? DEFAULT_ASSISTANT_SETTINGS;
  const policy = settings.contactAskPolicy;
  if (policy.type === "never") return null;
  if (options.suppressFollowUp) return null;
  if (options.kind !== "answer" && options.kind !== "no_answer") return null;
  if (
    policy.type === "buying_intent" &&
    !hasBuyingIntent(options.question, settings.extraIntentKeywords, settings.buyingIntentTerms)
  ) return null;
  if (asksHowToReachBusiness(options.question)) return null;

  const turns = parseConversationMemory(options.memory ?? undefined).turns;
  const assistantTurns = turns.filter((turn) => turn.role === "assistant").length;
  const minAssistantTurns =
    policy.type === "after_turns" ? policy.turns : settings.contactAskSkipFirstReply ? 1 : 0;
  if (assistantTurns < minAssistantTurns) return null;
  if (turns.filter((turn) => turn.contactAsk).length >= settings.contactAskMaxPerChat) return null;

  const pending = options.state?.pendingIntent ?? null;
  if (pending) return null;
  if ((options.state?.qualificationIgnoredCount ?? 0) > 0) return null;

  return nextContactField(options.state, settings.contactFields);
}

/** Blend a soft CTA into the answer (no "Quick question:" label). */
export function blendFollowUp(
  answer: string,
  field: ContactField,
  questionText: string,
  language: ChatLanguage,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  const q = questionText.trim().replace(/\?+$/, "?");
  const blendedAsk =
    language === "hi" ? q : q.charAt(0).toLowerCase() + q.slice(1);

  // Keep the knowledge answer byte-for-byte intact. The streaming route has
  // already sent it, so only an appended suffix may be added afterwards.
  return `${answer}\n\n${messages[ASK_KEYS[field].opener][language]} ${blendedAsk}`;
}

/** Append at most one contact request to an answer, following the rules above. */
export async function composeQualificationAnswer(
  answer: string,
  options: ComposeFollowUpOptions
): Promise<ComposedFollowUp> {
  const normalizedAnswer = answer.trim();
  if (!isAiQualificationEnabled()) {
    return { text: normalizedAnswer, pending: null, contactAsk: false };
  }

  const field = contactAskField(options);
  if (!field) return { text: normalizedAnswer, pending: null, contactAsk: false };

  const language = options.language ?? options.state?.conversationLanguage ?? "en";
  const messages = (options.settings ?? DEFAULT_ASSISTANT_SETTINGS).messages;
  const question = messages[ASK_KEYS[field].question][language];
  const nextPending = buildPendingIntent({
    field,
    question,
    source: options.kind === "no_answer" ? "no_answer_capture" : "follow_up",
    previous: options.state?.pendingIntent ?? null,
  });

  if (options.visitorId && !options.deferPersistence) {
    await setPendingIntent({
      orgId: options.orgId,
      visitorId: options.visitorId,
      pending: nextPending,
      language,
      stage: options.state?.conversationStage ?? "qualification",
    });
  }

  return {
    text: blendFollowUp(normalizedAnswer, field, question, language, messages),
    pending: nextPending,
    contactAsk: true,
  };
}
