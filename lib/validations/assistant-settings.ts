import { z } from "zod";

import {
  REPLY_MESSAGE_KEYS,
  REPLY_MESSAGE_MAX_LENGTH,
  REPLY_MESSAGE_META,
  replyMessageProblems,
  type ReplyMessageOverrides,
} from "@/lib/chat/reply-messages";
import { intentTermProblem } from "@/lib/qualification/buying-intent";

export const CHAT_LANGUAGES = ["en", "hi", "hinglish"] as const;

export const PERSONA_MAX_LENGTH = 300;

export const DEFAULT_PERSONA =
  "You are this website's sharp, friendly assistant—like ChatGPT or Gemini embedded on the site. Sound human: clear, warm, specific, and helpful. Write as if you work for this business.";

/** One line of up to 300 characters; blank means inherit. */
const personaSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(PERSONA_MAX_LENGTH, `The persona must be ${PERSONA_MAX_LENGTH} characters or fewer`))
  .nullable()
  .transform((value) => value || null);

/**
 * Sparse message overrides. Blank entries are dropped (they inherit), and each
 * message must keep exactly the placeholders it needs.
 */
export const replyMessageOverridesSchema = z
  .record(z.string(), z.record(z.string(), z.string().nullable()))
  .transform((value, ctx): ReplyMessageOverrides => {
    const result: ReplyMessageOverrides = {};
    for (const [key, byLanguage] of Object.entries(value)) {
      if (!(REPLY_MESSAGE_KEYS as readonly string[]).includes(key)) {
        ctx.addIssue({ code: "custom", message: `Unknown message "${key}"` });
        continue;
      }
      const messageKey = key as (typeof REPLY_MESSAGE_KEYS)[number];
      for (const [language, raw] of Object.entries(byLanguage)) {
        if (!(CHAT_LANGUAGES as readonly string[]).includes(language)) {
          ctx.addIssue({ code: "custom", message: `Unknown language "${language}"` });
          continue;
        }
        const text = raw?.trim();
        if (!text) continue;
        const label = `${REPLY_MESSAGE_META[messageKey].label} (${language})`;
        if (text.length > REPLY_MESSAGE_MAX_LENGTH) {
          ctx.addIssue({
            code: "custom",
            message: `${label} must be ${REPLY_MESSAGE_MAX_LENGTH} characters or fewer`,
          });
          continue;
        }
        const problems = replyMessageProblems(messageKey, text);
        if (problems.length) {
          ctx.addIssue({ code: "custom", message: `${label} ${problems.join("; ")}` });
          continue;
        }
        result[messageKey] = {
          ...result[messageKey],
          [language as (typeof CHAT_LANGUAGES)[number]]: text,
        };
      }
    }
    return result;
  });

const buyingIntentTermsSchema = z
  .array(z.string().trim().min(1).max(40, "Each buying-intent term must be 40 characters or fewer"))
  .min(1, "Keep at least one buying-intent term")
  .max(200, "At most 200 buying-intent terms")
  .superRefine((terms, ctx) => {
    for (const term of terms) {
      const problem = intentTermProblem(term);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }
  })
  .transform((terms) => [...new Set(terms)]);
export const REPLY_LENGTHS = ["short", "detailed"] as const;
export const CONTACT_ASK_POLICIES = ["buying_intent", "never", "after_turns"] as const;
export const CONTACT_FIELDS = ["phone", "email"] as const;

/** Sitewide reply style, edited in Admin → Assistant. */
const wholeNumber = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be between ${min} and ${max}`)
    .max(max, `${label} must be between ${min} and ${max}`);

export const platformAssistantSettingsSchema = z.object({
  shortMaxSentences: wholeNumber("Short replies: sentences", 1, 6),
  shortMaxWords: wholeNumber("Short replies: words", 30, 200),
  detailedMaxSentences: wholeNumber("Detailed replies: sentences", 1, 12),
  detailedMaxWords: wholeNumber("Detailed replies: words", 30, 400),
  maxBullets: wholeNumber("Bullets in a spec list", 0, 8),
  maxOutputTokens: wholeNumber("Output token cap", 200, 1200),
  styleRules: z
    .array(z.string().trim().min(1).max(300, "Each style rule must be 300 characters or fewer"))
    .max(10, "At most 10 style rules"),
  /** null uses DEFAULT_PERSONA. */
  persona: personaSchema,
  messages: replyMessageOverridesSchema,
  /** null uses DEFAULT_BUYING_INTENT_TERMS. */
  buyingIntentTerms: buyingIntentTermsSchema.nullable(),
  contactAskSkipFirstReply: z.boolean(),
  contactAskMaxPerChat: wholeNumber("Maximum contact asks per chat", 1, 3),
  retrievalChunkLimit: wholeNumber("Chunks per answer", 3, 8),
  retrievalSimilarityThreshold: z
    .number({ error: "Similarity threshold must be a number" })
    .min(0.3, "Similarity threshold must be between 0.30 and 0.70")
    .max(0.7, "Similarity threshold must be between 0.30 and 0.70")
    .transform((value) => Math.round(value * 100) / 100),
});

export type PlatformAssistantSettings = z.output<typeof platformAssistantSettingsSchema>;

/** Matches the migration defaults, so missing settings reproduce today's replies. */
export const DEFAULT_PLATFORM_ASSISTANT_SETTINGS: PlatformAssistantSettings = {
  shortMaxSentences: 3,
  shortMaxWords: 60,
  detailedMaxSentences: 6,
  detailedMaxWords: 150,
  maxBullets: 4,
  maxOutputTokens: 400,
  styleRules: [
    "When the visitor states a requirement (load, seats, range, size), recommend only options whose figures in the sources meet it, and say why; if none do, say so",
    "If asked about a brand, product or feature the business does not offer, but the sources show what it does offer, treat the question as answerable: say it is not offered and suggest the closest alternative from the sources",
    "When the visitor asks where a place is or how to get there, and the sources include its map link, add it as a markdown link such as [Open in Google Maps](URL)",
  ],
  persona: null,
  messages: {},
  buyingIntentTerms: null,
  contactAskSkipFirstReply: true,
  contactAskMaxPerChat: 1,
  retrievalChunkLimit: 5,
  retrievalSimilarityThreshold: 0.5,
};

const termListSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(30, "At most 30 entries");

const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().transform((value) => value || null);

const PHONE_PATTERN = /^[+\d\s()-]*$/;
const PHONE_PATTERN_MESSAGE = "Phone may contain only digits, spaces, +, ( ) and -";

const optionalPhone = z
  .string()
  .trim()
  .max(30)
  .regex(PHONE_PATTERN, PHONE_PATTERN_MESSAGE)
  .nullable()
  .transform((value) => value || null);

/** Where the "reach us directly" list comes from. `null` means both. */
export const CONTACT_SOURCES = ["configured_and_knowledge", "configured_only"] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];

export const EXTRA_CONTACT_KINDS = ["phone", "whatsapp", "email"] as const;
export const EXTRA_CONTACTS_MAX = 5;

/** A labelled number or email, e.g. "Riverside showroom: +91 90000 67890". */
const extraContactSchema = z
  .object({
    kind: z.enum(EXTRA_CONTACT_KINDS),
    value: z.string().trim().min(1, "Enter a number or email").max(254),
    label: z.string().trim().max(40).nullable().transform((value) => value || null),
  })
  .superRefine((contact, ctx) => {
    const valid =
      contact.kind === "email"
        ? z.email().safeParse(contact.value).success
        : contact.value.length <= 30 &&
          PHONE_PATTERN.test(contact.value) &&
          contact.value.replace(/\D/g, "").length >= 6;
    if (!valid) {
      ctx.addIssue({
        code: "custom",
        message: contact.kind === "email" ? "Enter a valid email" : "Enter a valid phone number",
        path: ["value"],
      });
    }
  });

export type ExtraContact = z.output<typeof extraContactSchema>;

/** Per-org overrides, edited on the org Assistant page. `null` inherits. */
export const orgAssistantSettingsSchema = z
  .object({
    businessDescription: optionalText(500),
    assistantInstructions: optionalText(1000),
    replyLength: z.enum(REPLY_LENGTHS).nullable(),
    contactAskPolicy: z.enum(CONTACT_ASK_POLICIES).nullable(),
    contactAskAfterTurns: z.number().int().min(1).max(10).nullable(),
    contactFields: z.array(z.enum(CONTACT_FIELDS)).min(1).max(2).nullable(),
    extraIntentKeywords: termListSchema.nullable(),
    productTerms: termListSchema.nullable(),
    allowedLanguages: z.array(z.enum(CHAT_LANGUAGES)).min(1).max(3).nullable(),
    defaultLanguage: z.enum(CHAT_LANGUAGES).nullable(),
    primaryPhone: optionalPhone,
    primaryEmail: z
      .union([z.email().max(254), z.literal("")])
      .nullable()
      .transform((value) => value || null),
    primaryWhatsapp: optionalPhone,
    extraContacts: z
      .array(extraContactSchema)
      .max(EXTRA_CONTACTS_MAX, `At most ${EXTRA_CONTACTS_MAX} extra contacts`)
      .nullable()
      .transform((value) => (value?.length ? value : null)),
    contactSource: z.enum(CONTACT_SOURCES).nullable(),
    persona: personaSchema,
    messages: replyMessageOverridesSchema,
  })
  .refine(
    (value) => value.contactAskPolicy !== "after_turns" || value.contactAskAfterTurns !== null,
    { message: "Choose after how many replies to ask", path: ["contactAskAfterTurns"] }
  )
  .refine(
    (value) =>
      !value.defaultLanguage ||
      !value.allowedLanguages ||
      value.allowedLanguages.includes(value.defaultLanguage),
    { message: "The default language must be one of the allowed languages", path: ["defaultLanguage"] }
  );

export type OrgAssistantSettings = z.output<typeof orgAssistantSettingsSchema>;

export const EMPTY_ORG_ASSISTANT_SETTINGS: OrgAssistantSettings = {
  businessDescription: null,
  assistantInstructions: null,
  replyLength: null,
  contactAskPolicy: null,
  contactAskAfterTurns: null,
  contactFields: null,
  extraIntentKeywords: null,
  productTerms: null,
  allowedLanguages: null,
  defaultLanguage: null,
  primaryPhone: null,
  primaryEmail: null,
  primaryWhatsapp: null,
  extraContacts: null,
  contactSource: null,
  persona: null,
  messages: {},
};
