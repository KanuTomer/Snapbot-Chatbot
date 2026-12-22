import { describe, expect, it } from "vitest";

import {
  DEFAULT_CONTACT_PREFERENCE,
  detectContactPreference,
  isPreferenceOnlyStatement,
} from "@/lib/qualification/contact-preference";
import { getContactPreferenceAck } from "@/lib/chat/language";

describe("preference-only statements", () => {
  it("recognises a statement that only sets a preference", () => {
    const text = "Please email me only, don't call or WhatsApp.";
    const after = detectContactPreference(text, DEFAULT_CONTACT_PREFERENCE);
    expect(after).toMatchObject({ email: "allowed", phone: "declined", whatsapp: "declined" });
    expect(isPreferenceOnlyStatement(text, DEFAULT_CONTACT_PREFERENCE, after)).toBe(true);
    expect(getContactPreferenceAck("en", after)).toBe("Noted — we'll only contact you by email.");
  });

  it.each([
    ["Contact me by email only", { email: "allowed", phone: "declined", whatsapp: "declined" }],
    ["Only via email please", { email: "allowed", phone: "declined", whatsapp: "declined" }],
    ["Don't call or WhatsApp me", { email: "unknown", phone: "declined", whatsapp: "declined" }],
    ["No phone, no email", { email: "declined", phone: "declined", whatsapp: "unknown" }],
    ["No WhatsApp please", { email: "unknown", phone: "unknown", whatsapp: "declined" }],
  ])("reads %s", (text, expected) => {
    expect(detectContactPreference(text, DEFAULT_CONTACT_PREFERENCE)).toMatchObject(expected);
  });

  it("does not treat questions or unchanged preferences as preference-only", () => {
    const question = "Can you email me the Saathi brochure?";
    const after = detectContactPreference(question, DEFAULT_CONTACT_PREFERENCE);
    expect(isPreferenceOnlyStatement(question, DEFAULT_CONTACT_PREFERENCE, after)).toBe(false);
    expect(
      isPreferenceOnlyStatement("Tell me about the Saathi", DEFAULT_CONTACT_PREFERENCE, DEFAULT_CONTACT_PREFERENCE)
    ).toBe(false);
  });

  it("acknowledges no-contact and declined channels in each language", () => {
    const noContact = { ...DEFAULT_CONTACT_PREFERENCE, noContact: true };
    expect(getContactPreferenceAck("en", noContact)).toBe("Understood — we won't contact you.");
    const declined = { ...DEFAULT_CONTACT_PREFERENCE, phone: "declined" as const, whatsapp: "declined" as const };
    expect(getContactPreferenceAck("en", declined)).toBe(
      "Noted — we won't contact you by phone and WhatsApp."
    );
    expect(getContactPreferenceAck("hinglish", { ...DEFAULT_CONTACT_PREFERENCE, email: "allowed" as const })).toBe(
      "Noted — hum aapse sirf email se contact karenge."
    );
  });
});
import { composeQualificationAnswer } from "@/lib/qualification/follow-up";
import type { ConversationState } from "@/lib/qualification/conversation-state";

const state = (contactPreference: ConversationState["contactPreference"]): ConversationState => ({
  visitorId: "visitor-1",
  profile: null,
  pendingIntent: null,
  conversationLanguage: "en",
  conversationStage: "discovery",
  qualificationIgnoredCount: 0,
  contactPreference,
});

describe("contact preferences", () => {
  it("makes email-only a durable refusal of phone and WhatsApp", () => {
    expect(detectContactPreference("Please contact me by email only")).toEqual({
      email: "allowed",
      phone: "declined",
      whatsapp: "declined",
      noContact: false,
    });
  });

  it("honors no-contact until an explicit channel reversal", () => {
    const optedOut = detectContactPreference("Do not contact me", DEFAULT_CONTACT_PREFERENCE);
    expect(optedOut.noContact).toBe(true);
    const reversed = detectContactPreference("You can email me", optedOut);
    expect(reversed).toMatchObject({ email: "allowed", noContact: false });
    expect(reversed.phone).toBe("declined");
  });

  it("does not treat ordinary questions as consent", () => {
    expect(detectContactPreference("What is your pricing?", DEFAULT_CONTACT_PREFERENCE)).toEqual(
      DEFAULT_CONTACT_PREFERENCE
    );
  });

  it("never adds a contact capture prompt after a no-contact preference", async () => {
    const result = await composeQualificationAnswer("I don't have that detail handy right now.", {
      question: "What is the price?",
      kind: "no_answer",
      orgId: "org-1",
      state: state({ email: "declined", phone: "declined", whatsapp: "declined", noContact: true }),
      deferPersistence: true,
    });
    expect(result.text).not.toMatch(/email|whatsapp|mobile|phone/i);
    expect(result.pending).toBeNull();
  });

  it("asks only for email when email-only was stated", async () => {
    const result = await composeQualificationAnswer("Here is the answer.", {
      question: "What is the price?",
      kind: "answer",
      orgId: "org-1",
      isKnowledgeAnswer: true,
      state: state({ email: "allowed", phone: "declined", whatsapp: "declined", noContact: false }),
      memory: {
        turns: [
          { role: "user", text: "Tell me about your product." },
          { role: "assistant", text: "It is a pickup truck." },
        ],
      },
      deferPersistence: true,
    });
    expect(result.text).toMatch(/email/i);
    expect(result.text).not.toMatch(/whatsapp|mobile number/i);
  });
});
