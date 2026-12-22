import { createHash } from "crypto";

import type { ChatLanguage } from "@/lib/chat/language";
import {
  resolveReplyMessages,
  type ReplyMessages,
} from "@/lib/chat/reply-messages";
import { DEFAULT_BUYING_INTENT_TERMS } from "@/lib/qualification/buying-intent";
import {
  CHAT_LANGUAGES,
  DEFAULT_PERSONA,
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  EMPTY_ORG_ASSISTANT_SETTINGS,
  orgAssistantSettingsSchema,
  platformAssistantSettingsSchema,
  type ContactSource,
  type ExtraContact,
  type OrgAssistantSettings,
  type PlatformAssistantSettings,
} from "@/lib/validations/assistant-settings";

export type ContactAskPolicy =
  | { type: "buying_intent" }
  | { type: "never" }
  | { type: "after_turns"; turns: number };

/** What one chat turn runs with: sitewide defaults overlaid with the org's settings. */
export type EffectiveAssistantSettings = {
  maxSentences: number;
  maxWords: number;
  maxBullets: number;
  maxOutputTokens: number;
  styleRules: string[];
  businessDescription: string | null;
  assistantInstructions: string | null;
  contactAskPolicy: ContactAskPolicy;
  contactFields: Array<"phone" | "email">;
  extraIntentKeywords: string[];
  productTerms: string[];
  allowedLanguages: ChatLanguage[];
  defaultLanguage: ChatLanguage | null;
  primaryPhone: string | null;
  primaryEmail: string | null;
  primaryWhatsapp: string | null;
  /** Labelled numbers and emails, listed after the main ones. */
  extraContacts: ExtraContact[];
  /** `configured_only` leaves numbers found in the knowledge out of replies. */
  contactSource: ContactSource;
  /** Opening line of both chat prompts; it sits above the fixed rules. */
  persona: string;
  messages: ReplyMessages;
  /** Sitewide list; the org's `extraIntentKeywords` add to it. */
  buyingIntentTerms: string[];
  contactAskSkipFirstReply: boolean;
  contactAskMaxPerChat: number;
  retrievalChunkLimit: number;
  retrievalSimilarityThreshold: number;
  /** Off: no history, retrieval logs, qualification, lead fields or contact asks. */
  analyticsEnabled: boolean;
  /** Changes whenever any setting does; part of the answer cache fingerprint. */
  fingerprint: string;
};

type Row = Record<string, unknown>;

function asRow(value: unknown): Row | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : null;
}

/** Database row (snake_case) → platform settings; invalid rows fall back to defaults. */
export function platformSettingsFromRow(value: unknown): PlatformAssistantSettings {
  const row = asRow(value);
  if (!row) return DEFAULT_PLATFORM_ASSISTANT_SETTINGS;
  const defaults = DEFAULT_PLATFORM_ASSISTANT_SETTINGS;
  // Columns added later fall back one by one, so a row from before their
  // migration keeps its other values.
  const parsed = platformAssistantSettingsSchema.safeParse({
    shortMaxSentences: row.short_max_sentences,
    shortMaxWords: row.short_max_words,
    detailedMaxSentences: row.detailed_max_sentences,
    detailedMaxWords: row.detailed_max_words,
    maxBullets: row.max_bullets,
    maxOutputTokens: row.max_output_tokens,
    styleRules: row.style_rules,
    persona: row.persona ?? null,
    messages: row.messages ?? {},
    buyingIntentTerms: row.buying_intent_terms ?? null,
    contactAskSkipFirstReply: row.contact_ask_skip_first_reply ?? defaults.contactAskSkipFirstReply,
    contactAskMaxPerChat: row.contact_ask_max_per_chat ?? defaults.contactAskMaxPerChat,
    retrievalChunkLimit: row.retrieval_chunk_limit ?? defaults.retrievalChunkLimit,
    retrievalSimilarityThreshold:
      row.retrieval_similarity_threshold == null
        ? defaults.retrievalSimilarityThreshold
        : Number(row.retrieval_similarity_threshold),
  });
  return parsed.success ? parsed.data : DEFAULT_PLATFORM_ASSISTANT_SETTINGS;
}

export function platformSettingsToRow(settings: PlatformAssistantSettings) {
  return {
    short_max_sentences: settings.shortMaxSentences,
    short_max_words: settings.shortMaxWords,
    detailed_max_sentences: settings.detailedMaxSentences,
    detailed_max_words: settings.detailedMaxWords,
    max_bullets: settings.maxBullets,
    max_output_tokens: settings.maxOutputTokens,
    style_rules: settings.styleRules,
    persona: settings.persona,
    messages: settings.messages,
    buying_intent_terms: settings.buyingIntentTerms,
    contact_ask_skip_first_reply: settings.contactAskSkipFirstReply,
    contact_ask_max_per_chat: settings.contactAskMaxPerChat,
    retrieval_chunk_limit: settings.retrievalChunkLimit,
    retrieval_similarity_threshold: settings.retrievalSimilarityThreshold,
  };
}

/** Database row (snake_case) → org settings; invalid rows inherit everything. */
export function orgSettingsFromRow(value: unknown): OrgAssistantSettings {
  const row = asRow(value);
  if (!row) return EMPTY_ORG_ASSISTANT_SETTINGS;
  const parsed = orgAssistantSettingsSchema.safeParse({
    businessDescription: row.business_description ?? null,
    assistantInstructions: row.assistant_instructions ?? null,
    replyLength: row.reply_length ?? null,
    contactAskPolicy: row.contact_ask_policy ?? null,
    contactAskAfterTurns: row.contact_ask_after_turns ?? null,
    contactFields: row.contact_fields ?? null,
    extraIntentKeywords: row.extra_intent_keywords ?? null,
    productTerms: row.product_terms ?? null,
    allowedLanguages: row.allowed_languages ?? null,
    defaultLanguage: row.default_language ?? null,
    primaryPhone: row.primary_phone ?? null,
    primaryEmail: row.primary_email ?? null,
    primaryWhatsapp: row.primary_whatsapp ?? null,
    extraContacts: row.extra_contacts ?? null,
    contactSource: row.contact_source ?? null,
    persona: row.persona ?? null,
    messages: row.messages ?? {},
  });
  return parsed.success ? parsed.data : EMPTY_ORG_ASSISTANT_SETTINGS;
}

export function orgSettingsToRow(settings: OrgAssistantSettings) {
  return {
    business_description: settings.businessDescription,
    assistant_instructions: settings.assistantInstructions,
    reply_length: settings.replyLength,
    contact_ask_policy: settings.contactAskPolicy,
    contact_ask_after_turns:
      settings.contactAskPolicy === "after_turns" ? settings.contactAskAfterTurns : null,
    contact_fields: settings.contactFields,
    extra_intent_keywords: settings.extraIntentKeywords,
    product_terms: settings.productTerms,
    allowed_languages: settings.allowedLanguages,
    default_language: settings.defaultLanguage,
    primary_phone: settings.primaryPhone,
    primary_email: settings.primaryEmail,
    primary_whatsapp: settings.primaryWhatsapp,
    extra_contacts: settings.extraContacts,
    contact_source: settings.contactSource,
    persona: settings.persona,
    messages: settings.messages,
  };
}

export function isOrgSettingsCustomized(settings: OrgAssistantSettings): boolean {
  return Object.entries(settings).some(([key, value]) =>
    key === "messages" ? Object.keys(value ?? {}).length > 0 : value !== null
  );
}

export function resolveAssistantSettings(
  platform: PlatformAssistantSettings = DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  org: OrgAssistantSettings = EMPTY_ORG_ASSISTANT_SETTINGS,
  analyticsEnabled = true
): EffectiveAssistantSettings {
  const detailed = org.replyLength === "detailed";
  // Contact asks only exist to capture leads, so they stop with analytics.
  const policy: ContactAskPolicy =
    !analyticsEnabled || org.contactAskPolicy === "never"
      ? { type: "never" }
      : org.contactAskPolicy === "after_turns" && org.contactAskAfterTurns
        ? { type: "after_turns", turns: org.contactAskAfterTurns }
        : { type: "buying_intent" };
  const allowedLanguages = org.allowedLanguages?.length
    ? CHAT_LANGUAGES.filter((language) => org.allowedLanguages?.includes(language))
    : [...CHAT_LANGUAGES];

  const settings: Omit<EffectiveAssistantSettings, "fingerprint"> = {
    maxSentences: detailed ? platform.detailedMaxSentences : platform.shortMaxSentences,
    maxWords: detailed ? platform.detailedMaxWords : platform.shortMaxWords,
    maxBullets: platform.maxBullets,
    maxOutputTokens: platform.maxOutputTokens,
    styleRules: platform.styleRules,
    businessDescription: org.businessDescription,
    assistantInstructions: org.assistantInstructions,
    contactAskPolicy: policy,
    contactFields: org.contactFields?.length ? org.contactFields : ["phone", "email"],
    extraIntentKeywords: org.extraIntentKeywords ?? [],
    productTerms: org.productTerms ?? [],
    allowedLanguages,
    defaultLanguage:
      org.defaultLanguage && allowedLanguages.includes(org.defaultLanguage)
        ? org.defaultLanguage
        : null,
    primaryPhone: org.primaryPhone,
    primaryEmail: org.primaryEmail,
    primaryWhatsapp: org.primaryWhatsapp,
    extraContacts: org.extraContacts ?? [],
    contactSource: org.contactSource ?? "configured_and_knowledge",
    persona: org.persona ?? platform.persona ?? DEFAULT_PERSONA,
    messages: resolveReplyMessages(platform.messages, org.messages),
    buyingIntentTerms: platform.buyingIntentTerms ?? DEFAULT_BUYING_INTENT_TERMS,
    contactAskSkipFirstReply: platform.contactAskSkipFirstReply,
    contactAskMaxPerChat: platform.contactAskMaxPerChat,
    retrievalChunkLimit: platform.retrievalChunkLimit,
    retrievalSimilarityThreshold: platform.retrievalSimilarityThreshold,
    analyticsEnabled,
  };
  return {
    ...settings,
    fingerprint: createHash("sha256")
      .update(JSON.stringify(settings))
      .digest("hex")
      .slice(0, 16),
  };
}

export const DEFAULT_ASSISTANT_SETTINGS = resolveAssistantSettings();

/**
 * The `assistantSettings` object the prepare RPCs return:
 * `{ platform, organization, analyticsEnabled }`. `analyticsEnabled` is absent
 * before the analytics switch migration, which keeps today's behaviour (on).
 */
export function parsePreparedAssistantSettings(value: unknown): EffectiveAssistantSettings {
  const payload = asRow(value);
  if (!payload) return DEFAULT_ASSISTANT_SETTINGS;
  return resolveAssistantSettings(
    platformSettingsFromRow(payload.platform),
    orgSettingsFromRow(payload.organization),
    payload.analyticsEnabled !== false
  );
}
