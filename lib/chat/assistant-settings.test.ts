import { describe, expect, it } from "vitest";

import {
  DEFAULT_ASSISTANT_SETTINGS,
  orgSettingsFromRow,
  orgSettingsToRow,
  parsePreparedAssistantSettings,
  resolveAssistantSettings,
} from "@/lib/chat/assistant-settings";
import { withPrimaryContact } from "@/lib/chat/contact-from-knowledge";
import type { ConversationMemory } from "@/lib/chat/conversation-memory";
import {
  detectLanguage,
  getClarificationReply,
  getContactPreferenceAck,
  getGeneralAck,
  getLeadFieldAck,
  getNoAnswerMessage,
  getNoAnswerWithContact,
} from "@/lib/chat/language";
import {
  DEFAULT_REPLY_MESSAGES,
  renderReplyMessage,
  resolveReplyMessages,
} from "@/lib/chat/reply-messages";
import { buildAnswerStyleRules, buildBusinessInstructions } from "@/lib/gemini/answer-style";
import {
  DEFAULT_BUYING_INTENT_TERMS,
  intentTermProblem,
  matchesIntentTerms,
} from "@/lib/qualification/buying-intent";
import { DEFAULT_CONTACT_PREFERENCE } from "@/lib/qualification/contact-preference";
import type { ConversationState } from "@/lib/qualification/conversation-state";
import { composeQualificationAnswer, hasBuyingIntent } from "@/lib/qualification/follow-up";
import {
  DEFAULT_PERSONA,
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  EMPTY_ORG_ASSISTANT_SETTINGS,
  orgAssistantSettingsSchema,
  platformAssistantSettingsSchema,
  type OrgAssistantSettings,
  type PlatformAssistantSettings,
} from "@/lib/validations/assistant-settings";

type Settings = ReturnType<typeof resolveAssistantSettings>;

const settingsWith = (
  platform: Partial<PlatformAssistantSettings> = {},
  org: Partial<OrgAssistantSettings> = {}
): Settings =>
  resolveAssistantSettings(
    { ...DEFAULT_PLATFORM_ASSISTANT_SETTINGS, ...platform },
    { ...EMPTY_ORG_ASSISTANT_SETTINGS, ...org }
  );

const validPlatform = (overrides: Partial<PlatformAssistantSettings>) =>
  platformAssistantSettingsSchema.safeParse({ ...DEFAULT_PLATFORM_ASSISTANT_SETTINGS, ...overrides })
    .success;

const validOrg = (overrides: Record<string, unknown>) =>
  orgAssistantSettingsSchema.safeParse({ ...EMPTY_ORG_ASSISTANT_SETTINGS, ...overrides });

/** The platform row the migrations seed, before any column added later. */
const SEEDED_PLATFORM_ROW = {
  short_max_sentences: 3,
  short_max_words: 60,
  detailed_max_sentences: 6,
  detailed_max_words: 150,
  max_bullets: 4,
  max_output_tokens: 400,
  style_rules: DEFAULT_PLATFORM_ASSISTANT_SETTINGS.styleRules,
};

const state = (overrides: Partial<ConversationState> = {}): ConversationState => ({
  visitorId: null,
  profile: null,
  pendingIntent: null,
  conversationLanguage: "en",
  conversationStage: "discovery",
  qualificationIgnoredCount: 0,
  contactPreference: DEFAULT_CONTACT_PREFERENCE,
  ...overrides,
});

const NO_TURNS: ConversationMemory = { turns: [] };
const AFTER_ONE_ANSWER: ConversationMemory = {
  turns: [
    { role: "user", text: "What trucks do you sell?" },
    { role: "assistant", text: "We sell the Dost and Bada Dost ranges." },
  ],
};
const AFTER_TWO_ANSWERS: ConversationMemory = {
  turns: [
    ...AFTER_ONE_ANSWER.turns,
    { role: "user", text: "Which has more payload?" },
    { role: "assistant", text: "The Bada Dost i6." },
  ],
};
const AFTER_ONE_ASK: ConversationMemory = {
  turns: [
    { role: "user", text: "Price?" },
    { role: "assistant", text: "Our team can share it.", contactAsk: true },
    { role: "user", text: "9876543210" },
    { role: "assistant", text: "Thanks!" },
  ],
};

const compose = (
  question: string,
  settings: Settings,
  memory: ConversationMemory = AFTER_ONE_ANSWER,
  conversationState: ConversationState = state()
) =>
  composeQualificationAnswer("Answer.", {
    question,
    kind: "answer",
    orgId: "org-1",
    language: "en",
    state: conversationState,
    memory,
    deferPersistence: true,
    settings,
  });

describe("defaults", () => {
  it("reproduce today's behaviour when nothing is saved", () => {
    expect(DEFAULT_ASSISTANT_SETTINGS).toMatchObject({
      maxSentences: 3,
      maxWords: 60,
      maxBullets: 4,
      maxOutputTokens: 400,
      contactAskPolicy: { type: "buying_intent" },
      contactFields: ["phone", "email"],
      allowedLanguages: ["en", "hi", "hinglish"],
      defaultLanguage: null,
      persona: DEFAULT_PERSONA,
      messages: DEFAULT_REPLY_MESSAGES,
      buyingIntentTerms: DEFAULT_BUYING_INTENT_TERMS,
      contactAskSkipFirstReply: true,
      contactAskMaxPerChat: 1,
      retrievalChunkLimit: 5,
      retrievalSimilarityThreshold: 0.5,
    });
    expect(settingsWith().fingerprint).toBe(DEFAULT_ASSISTANT_SETTINGS.fingerprint);
  });

  it("keep today's fixed reply text", () => {
    expect(getNoAnswerMessage("en")).toBe("I don't have that detail handy right now.");
    expect(getNoAnswerWithContact("en", { kind: "phone", value: "+91 90000 12345" })).toBe(
      "I don't have that detail here, but our team can help — call +91 90000 12345."
    );
    expect(getNoAnswerWithContact("hinglish", { kind: "email", value: "a@b.com" })).toBe(
      "Yeh detail abhi mere paas nahi hai, lekin hamari team help kar sakti hai — a@b.com par email karein."
    );
    expect(
      getContactPreferenceAck("en", {
        ...DEFAULT_CONTACT_PREFERENCE,
        email: "allowed",
        whatsapp: "allowed",
      })
    ).toBe("Noted — we'll only contact you by email and WhatsApp.");
    expect(
      getContactPreferenceAck("hi", { ...DEFAULT_CONTACT_PREFERENCE, phone: "declined" })
    ).toBe("ठीक है — हम आपसे फ़ोन से संपर्क नहीं करेंगे।");
    expect(getLeadFieldAck("en", "team_size")).toBe("Thanks — I've noted your team size.");
    expect(getLeadFieldAck("en", "toString")).toBe("Thanks — I've noted that.");
    expect(getClarificationReply("hinglish")).toMatch(/^Bilkul/);
    expect(getGeneralAck("en")).toBe("Sounds good! Let me know if you have any other questions.");
  });
});

describe("resolving sitewide and org settings", () => {
  it("lets the org pick the detailed limits the admin defined", () => {
    expect(
      settingsWith({ detailedMaxSentences: 5, detailedMaxWords: 120 }, { replyLength: "detailed" })
    ).toMatchObject({ maxSentences: 5, maxWords: 120 });
  });

  it("changes the fingerprint when any setting changes", () => {
    for (const settings of [
      settingsWith({}, { productTerms: ["Bada Dost"] }),
      settingsWith({ retrievalSimilarityThreshold: 0.6 }),
    ]) {
      expect(settings.fingerprint).not.toBe(DEFAULT_ASSISTANT_SETTINGS.fingerprint);
    }
  });

  it("drops a default language that isn't allowed", () => {
    expect(
      settingsWith({}, { allowedLanguages: ["en"], defaultLanguage: "hi" }).defaultLanguage
    ).toBeNull();
  });

  it("prefers the org's persona over the admin's", () => {
    expect(settingsWith({ persona: "Admin persona." }).persona).toBe("Admin persona.");
    expect(settingsWith({ persona: "Admin persona." }, { persona: "Org persona." }).persona).toBe(
      "Org persona."
    );
  });

  it("layers wording per message and language: default, then sitewide, then org", () => {
    const messages = resolveReplyMessages(
      { noAnswer: { en: "Sitewide.", hi: "साइटवाइड।" } },
      { noAnswer: { en: "Org." } }
    );
    expect(messages.noAnswer).toEqual({
      en: "Org.",
      hi: "साइटवाइड।",
      hinglish: DEFAULT_REPLY_MESSAGES.noAnswer.hinglish,
    });
    expect(messages.generalAck).toEqual(DEFAULT_REPLY_MESSAGES.generalAck);
  });
});

describe("reading stored settings", () => {
  it("falls back to defaults when the RPC sends no settings", () => {
    expect(parsePreparedAssistantSettings(undefined)).toEqual(DEFAULT_ASSISTANT_SETTINGS);
  });

  it("defaults columns a row doesn't have yet", () => {
    expect(
      parsePreparedAssistantSettings({ platform: SEEDED_PLATFORM_ROW, organization: null })
    ).toEqual(DEFAULT_ASSISTANT_SETTINGS);
  });

  it("reads snake_case rows and ignores an invalid platform row", () => {
    const settings = parsePreparedAssistantSettings({
      platform: { short_max_sentences: 99 },
      organization: { reply_length: "detailed", product_terms: ["Saathi"] },
    });
    expect(settings.maxSentences).toBe(DEFAULT_PLATFORM_ASSISTANT_SETTINGS.detailedMaxSentences);
    expect(settings.productTerms).toEqual(["Saathi"]);
  });

  it("reads numeric thresholds and message JSON", () => {
    const settings = parsePreparedAssistantSettings({
      platform: {
        ...SEEDED_PLATFORM_ROW,
        retrieval_similarity_threshold: "0.55",
        retrieval_chunk_limit: 6,
        messages: { generalAck: { en: "Cool." } },
      },
      organization: { messages: { generalAck: { hi: "ठीक।" } } },
    });
    expect(settings.retrievalSimilarityThreshold).toBe(0.55);
    expect(settings.retrievalChunkLimit).toBe(6);
    expect(settings.messages.generalAck).toEqual({
      en: "Cool.",
      hi: "ठीक।",
      hinglish: DEFAULT_REPLY_MESSAGES.generalAck.hinglish,
    });
  });

  it("round-trips org settings through the database row shape", () => {
    const input = orgAssistantSettingsSchema.parse({
      ...EMPTY_ORG_ASSISTANT_SETTINGS,
      contactAskPolicy: "after_turns",
      contactAskAfterTurns: 3,
      primaryEmail: "enquiry@example.com",
      messages: { noAnswer: { en: "Sorry." } },
    });
    expect(orgSettingsFromRow(orgSettingsToRow(input))).toEqual(input);
  });

  it("never asks for contact details when the org's analytics is off", () => {
    const org = orgAssistantSettingsSchema.parse({
      ...EMPTY_ORG_ASSISTANT_SETTINGS,
      contactAskPolicy: "after_turns",
      contactAskAfterTurns: 2,
    });
    const off = resolveAssistantSettings(undefined, org, false);
    expect(off.analyticsEnabled).toBe(false);
    expect(off.contactAskPolicy).toEqual({ type: "never" });
    expect(resolveAssistantSettings(undefined, org).contactAskPolicy).toEqual({
      type: "after_turns",
      turns: 2,
    });
  });

  it("reads the analytics switch from the prepare payload, on when absent", () => {
    expect(parsePreparedAssistantSettings({ platform: null, organization: null }).analyticsEnabled).toBe(true);
    const off = parsePreparedAssistantSettings({
      platform: null,
      organization: null,
      analyticsEnabled: false,
    });
    expect(off.analyticsEnabled).toBe(false);
    expect(off.contactAskPolicy).toEqual({ type: "never" });
  });
});

describe("validation", () => {
  it("bounds the admin's numbers", () => {
    for (const bad of [
      { contactAskMaxPerChat: 4 },
      { retrievalChunkLimit: 2 },
      { retrievalChunkLimit: 9 },
      { retrievalSimilarityThreshold: 0.29 },
      { retrievalSimilarityThreshold: 0.71 },
    ]) {
      expect(validPlatform(bad)).toBe(false);
    }
  });

  it("requires a turn count for the after-turns policy", () => {
    expect(validOrg({ contactAskPolicy: "after_turns" }).success).toBe(false);
  });

  it("stores the persona as one line of at most 300 characters", () => {
    expect(validOrg({ persona: "  You are\nAcme's   assistant. " }).data?.persona).toBe(
      "You are Acme's assistant."
    );
    expect(validOrg({ persona: "a".repeat(301) }).success).toBe(false);
  });

  it("keeps valid wording overrides and drops blank ones", () => {
    const result = validOrg({
      messages: { noAnswerCall: { en: "  Ring {contact}.  ", hi: "  " }, generalAck: { hinglish: "" } },
    });
    expect(result.data?.messages).toEqual({ noAnswerCall: { en: "Ring {contact}." } });
  });

  it("rejects wording that drops, misplaces or invents a placeholder", () => {
    const missing = validOrg({ messages: { noAnswerCall: { en: "Call us." } } });
    expect(JSON.stringify(missing.error?.issues)).toContain("must include {contact}");
    for (const messages of [
      { noAnswerCall: { en: "Call {phone} or {contact}." } },
      { generalAck: { en: "Thanks {contact}" } },
      { preferenceOnly: { en: "Only by {contact}" } },
      { madeUp: { en: "Hi" } },
      { generalAck: { fr: "Salut" } },
    ]) {
      expect(validOrg({ messages }).success).toBe(false);
    }
  });

  it("caps wording at 400 characters", () => {
    expect(validOrg({ messages: { generalAck: { en: "a".repeat(401) } } }).success).toBe(false);
    expect(validOrg({ messages: { generalAck: { en: "a".repeat(400) } } }).success).toBe(true);
  });

  it("renders placeholders literally, even with $ in the value", () => {
    expect(renderReplyMessage("Call {contact} now", { contact: "$& 123" })).toBe("Call $& 123 now");
  });
});

describe("prompt rules", () => {
  it("renders the default limits and keeps the fixed rules", () => {
    const rules = buildAnswerStyleRules();
    expect(rules).toContain(
      "- Answer in 1–3 short sentences (about 60 words at most). Use up to 4 short bullets only when listing specs or features"
    );
    expect(rules).toContain("- Do not ask the visitor for their phone number");
    expect(rules).toContain("- Only use URLs that appear in the sources");
  });

  it("keeps the fixed rules even when the admin removes every style rule", () => {
    const rules = buildAnswerStyleRules(settingsWith({ styleRules: [], maxBullets: 0 }));
    expect(rules).toContain("Do not use bullets");
    expect(rules).toContain("- No greeting, sign-off");
    expect(rules).toContain("- Only use URLs that appear in the sources");
  });

  it("frames business instructions as subordinate to the rules", () => {
    expect(buildBusinessInstructions()).toBe("");
    const block = buildBusinessInstructions(
      settingsWith({}, { businessDescription: "An LCV dealer.", assistantInstructions: "Mention the showroom." })
    );
    expect(block).toMatch(/rules above, which always take precedence/);
    expect(block).toContain("- About the business: An LCV dealer.");
    expect(block).toContain("- Business instructions: Mention the showroom.");
  });
});

describe("language with settings", () => {
  it("ignores product terms that look like Hinglish", () => {
    // "tum" is a Hinglish word, so a product named "Tum Tum" reads as Hinglish.
    expect(detectLanguage("Tum Tum price?")).toBe("hinglish");
    expect(detectLanguage("Tum Tum price?", "en", { productTerms: ["tum tum"] })).toBe("en");
    expect(detectLanguage("Tum Tum kitne ka hai?", "en", { productTerms: ["Tum Tum"] })).toBe(
      "hinglish"
    );
  });

  it("falls back to the default language for languages that aren't allowed", () => {
    expect(
      detectLanguage("सर्विस सेंटर कहाँ है?", "en", {
        allowedLanguages: ["en", "hinglish"],
        defaultLanguage: "hinglish",
      })
    ).toBe("hinglish");
    expect(detectLanguage("सर्विस सेंटर कहाँ है?", "en", { allowedLanguages: ["en"] })).toBe("en");
  });

  it("uses the default language when the message gives no signal", () => {
    expect(detectLanguage("Saathi?", "en", { defaultLanguage: "hinglish" })).toBe("hinglish");
    expect(detectLanguage("Saathi?")).toBe("en");
  });
});

describe("contact asks", () => {
  it("never asks when the org turned asks off", async () => {
    expect((await compose("What is the price?", settingsWith({}, { contactAskPolicy: "never" }))).contactAsk).toBe(false);
  });

  it("asks after the configured number of replies without buying intent", async () => {
    const settings = settingsWith({}, { contactAskPolicy: "after_turns", contactAskAfterTurns: 2 });
    expect((await compose("Does it have AC?", settings)).contactAsk).toBe(false);
    expect((await compose("Does it have AC?", settings, AFTER_TWO_ANSWERS)).contactAsk).toBe(true);
  });

  it("asks for the first field in the org's order", async () => {
    const result = await compose("What is the price?", settingsWith({}, { contactFields: ["email", "phone"] }));
    expect(result.pending?.field).toBe("email");
  });

  it("asks in the first reply only when the admin allows it", async () => {
    expect((await compose("What is the price?", DEFAULT_ASSISTANT_SETTINGS, NO_TURNS)).contactAsk).toBe(false);
    expect(
      (await compose("What is the price?", settingsWith({ contactAskSkipFirstReply: false }), NO_TURNS)).contactAsk
    ).toBe(true);
  });

  it("allows a second ask only when the maximum is raised", async () => {
    const gavePhone = state({
      profile: {
        name: null,
        email: null,
        phone: "9876543210",
        phoneE164: "+919876543210",
        company: null,
        team_size: null,
        budget: null,
        timeline: null,
        use_case: null,
        current_solution: null,
        profile_completeness: 0.2,
      },
    });
    expect(
      (await compose("What is the price?", DEFAULT_ASSISTANT_SETTINGS, AFTER_ONE_ASK, gavePhone)).contactAsk
    ).toBe(false);
    const second = await compose("What is the price?", settingsWith({ contactAskMaxPerChat: 2 }), AFTER_ONE_ASK, gavePhone);
    expect(second.contactAsk).toBe(true);
    expect(second.pending?.field).toBe("email");
  });

  it("uses the sitewide and org wording", async () => {
    const settings = settingsWith(
      { messages: { askPhoneOpener: { en: "Want a callback?" } } },
      { messages: { askPhoneQuestion: { en: "Your number, please?" } } }
    );
    const result = await compose("What is the price?", settings);
    expect(result.text).toBe("Answer.\n\nWant a callback? your number, please?");
    expect(result.pending?.question).toBe("Your number, please?");
  });
});

// The regex the word list replaced. follow-up.test.ts covers the Hinglish and
// "available" cases; these cover spacing, hyphens, Devanagari and word edges.
const OLD_BUYING_INTENT =
  /\b(price|prices|pricing|cost|costs|quote|quotation|on[- ]?road|ex[- ]?showroom|emi|finance|financing|loan|down ?payment|test ?drive|book|booking|availability|available (?:now|today|immediately|for (?:delivery|booking|sale|purchase))|in stock|delivery|visit|call ?back|call me|interested|buy|buying|purchase|order|kitne (?:ka|ki|ke|mein|me|paise|rupaye|rupay)|kimat|keemat|daam|paise lagenge)\b|कीमत|दाम|बुक/i;

describe("buying-intent words", () => {
  it.each([
    "What is the on-road price of the i6?",
    "onroad price please",
    "Any EMI options?",
    "I'd like a testdrive",
    "Please call me back",
    "I want a callback",
    "What down payment do you need?",
    "Iski keemat kya hai?",
    "इसकी कीमत क्या है?",
    "बुकिंग कैसे करें?",
    "दाम बताइए",
    "Where can I order one?",
    "How many seats does it have?",
    "Tell me about the bookshelf",
    "Show me the Facebook page",
  ])("matches the old regex: %s", (question) => {
    expect(hasBuyingIntent(question)).toBe(OLD_BUYING_INTENT.test(question));
  });

  it("treats a space or hyphen as optional and * as a prefix", () => {
    expect(matchesIntentTerms("need a down-payment plan", ["down payment"])).toBe(true);
    expect(matchesIntentTerms("bookings open?", ["book"])).toBe(false);
    expect(matchesIntentTerms("bookings open?", ["book*"])).toBe(true);
  });

  it("rejects bare kitna, kitne and available, and odd characters", () => {
    expect(intentTermProblem("kitna")).toMatch(/too broad/);
    expect(intentTermProblem("Available*")).toMatch(/too broad/);
    expect(intentTermProblem("kitne ka")).toBeNull();
    expect(intentTermProblem("price(")).toMatch(/letters, numbers/);
    expect(validPlatform({ buyingIntentTerms: ["price", "available"] })).toBe(false);
  });

  it("lets the admin replace the list while org keywords still add to it", async () => {
    const settings = settingsWith({ buyingIntentTerms: ["fleet deal"] }, { extraIntentKeywords: ["exchange"] });
    const intent = (question: string) =>
      hasBuyingIntent(question, settings.extraIntentKeywords, settings.buyingIntentTerms);
    expect(intent("What's the price?")).toBe(false);
    expect(intent("Any fleet deal?")).toBe(true);
    expect(intent("Do you take exchange?")).toBe(true);
    expect((await compose("Do you take exchange?", DEFAULT_ASSISTANT_SETTINGS)).contactAsk).toBe(false);
    expect((await compose("Do you take exchange?", settings)).contactAsk).toBe(true);
  });
});

describe("primary contact", () => {
  it("puts the configured contact first without duplicating it", () => {
    const contact = withPrimaryContact(
      { emails: ["old@example.com"], phones: ["+91 90000 12345", "022 1234 5678"], tollFree: [] },
      { phone: "9000012345", email: "enquiry@example.com" }
    );
    expect(contact.phones).toEqual(["9000012345", "022 1234 5678"]);
    expect(contact.emails).toEqual(["enquiry@example.com", "old@example.com"]);
  });
});
