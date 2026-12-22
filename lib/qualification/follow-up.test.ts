import { describe, expect, it } from "vitest";

import type { ConversationMemory } from "@/lib/chat/conversation-memory";
import { DEFAULT_CONTACT_PREFERENCE } from "@/lib/qualification/contact-preference";
import type { ConversationState } from "@/lib/qualification/conversation-state";
import {
  composeQualificationAnswer,
  hasBuyingIntent,
} from "@/lib/qualification/follow-up";

const ANSWER = "The Bada Dost i6 carries a rated payload of 2567 kg.";

const baseState = (overrides: Partial<ConversationState> = {}): ConversationState => ({
  visitorId: null,
  profile: null,
  pendingIntent: null,
  conversationLanguage: "en",
  conversationStage: "discovery",
  qualificationIgnoredCount: 0,
  contactPreference: DEFAULT_CONTACT_PREFERENCE,
  ...overrides,
});

const afterOneAnswer: ConversationMemory = {
  turns: [
    { role: "user", text: "What trucks do you sell?" },
    { role: "assistant", text: "We sell the Dost, Bada Dost, Partner and MiTR ranges." },
  ],
};

const afterContactAsk: ConversationMemory = {
  turns: [
    ...afterOneAnswer.turns,
    { role: "user", text: "What is the price of the Saathi?" },
    { role: "assistant", text: "Our sales team can share prices.", contactAsk: true },
  ],
};

async function compose(
  question: string,
  options: {
    memory?: ConversationMemory;
    state?: ConversationState;
    kind?: string;
    language?: "en" | "hi" | "hinglish";
  } = {}
) {
  return composeQualificationAnswer(ANSWER, {
    question,
    kind: options.kind ?? "answer",
    orgId: "org-1",
    language: options.language ?? "en",
    state: options.state ?? baseState(),
    memory: options.memory ?? afterOneAnswer,
    isKnowledgeAnswer: true,
    deferPersistence: true,
  });
}

describe("composeQualificationAnswer contact asks", () => {
  it("never asks on the first answer of a chat", async () => {
    const result = await compose("What is the on-road price of the i6?", {
      memory: { turns: [] },
    });
    expect(result).toMatchObject({ text: ANSWER, contactAsk: false, pending: null });
  });

  it("does not ask after a plain spec question", async () => {
    const result = await compose("What is the payload of the Bada Dost i6?");
    expect(result.contactAsk).toBe(false);
    expect(result.text).toBe(ANSWER);
  });

  it.each([
    "What is the on-road price of the Bada Dost i6?",
    "Can I book a test drive this week?",
    "Is the Partner 17 ft available in stock?",
    "Do you offer EMI or finance options?",
  ])("asks for a phone number once on buying intent: %s", async (question) => {
    const result = await compose(question);
    expect(result.contactAsk).toBe(true);
    expect(result.text.startsWith(ANSWER)).toBe(true);
    expect(result.text).toMatch(/sales team to call you/i);
    expect(result.text).toMatch(/whatsapp or mobile number/i);
    expect(result.pending?.field).toBe("phone");
  });

  it("does not ask again once this chat already asked", async () => {
    const result = await compose("What about the price of the Partner?", {
      memory: afterContactAsk,
    });
    expect(result.contactAsk).toBe(false);
  });

  it("does not ask while an earlier ask is pending or after a skip", async () => {
    const pendingState = baseState({
      pendingIntent: {
        field: "phone",
        question: "q",
        askedAt: new Date().toISOString(),
        attempts: 1,
        ignoredCount: 0,
        source: "follow_up",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    });
    expect((await compose("What is the price?", { state: pendingState })).contactAsk).toBe(false);
    expect(
      (await compose("What is the price?", {
        state: baseState({ qualificationIgnoredCount: 1 }),
      })).contactAsk
    ).toBe(false);
  });

  it("does not ask for the visitor's number when they ask how to reach the business", async () => {
    for (const question of [
      "Can we reach you on WhatsApp for the price?",
      "How can I reach the Riverside showroom?",
      "What is your phone number for booking?",
    ]) {
      expect((await compose(question)).contactAsk).toBe(false);
    }
  });

  it("respects no-contact and already-known numbers", async () => {
    const noContact = baseState({
      contactPreference: { ...DEFAULT_CONTACT_PREFERENCE, noContact: true },
    });
    expect((await compose("What is the price?", { state: noContact })).contactAsk).toBe(false);

    const known = baseState({
      profile: { phone: "[phone provided]", email: "[email provided]" } as ConversationState["profile"],
    });
    expect((await compose("What is the price?", { state: known })).contactAsk).toBe(false);
  });

  it("does not append a capture to a no-answer reply without buying intent", async () => {
    const result = await compose("Do you sell electric buses?", { kind: "no_answer" });
    expect(result.contactAsk).toBe(false);
    expect(result.text).toBe(ANSWER);
  });

  it("asks in Hinglish for Hinglish buying intent", async () => {
    const result = await compose("Bada Dost i6 kitne ka hai?", { language: "hinglish" });
    expect(result.contactAsk).toBe(true);
    expect(result.text).toMatch(/sales team aapko price aur availability/i);
  });
});

describe("hasBuyingIntent", () => {
  it("separates buying intent from spec questions", () => {
    expect(hasBuyingIntent("What's the ex-showroom price?")).toBe(true);
    expect(hasBuyingIntent("I want to buy two trucks")).toBe(true);
    expect(hasBuyingIntent("What engine does the Saathi have?")).toBe(false);
    expect(hasBuyingIntent("Where are your service centres?")).toBe(false);
  });

  it.each([
    ["Bada Dost i6 kitne ka hai?", true],
    ["kitne mein milega?", true],
    ["iske kitne paise lagenge", true],
    ["daam kitna hai?", true],
    ["aur mileage kitna hai?", false],
    ["payload kitna hai?", false],
    ["kitni seats hain?", false],
    ["kitne service centre hain?", false],
  ])("Hinglish %s → buying intent %s", (question, expected) => {
    expect(hasBuyingIntent(question)).toBe(expected);
  });

  it.each([
    ["Is AC available?", false],
    ["Is power steering available on the Saathi?", false],
    ["Is the i6 available in CNG?", false],
    ["Is the i6 in stock?", true],
    ["Is the Partner available for delivery this month?", true],
    ["Is it available now?", true],
    ["Can you check availability in Riverside?", true],
  ])("availability %s → buying intent %s", (question, expected) => {
    expect(hasBuyingIntent(question)).toBe(expected);
  });
});
