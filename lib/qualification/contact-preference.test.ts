import { describe, expect, it } from "vitest";

import {
  DEFAULT_CONTACT_PREFERENCE,
  detectContactPreference,
} from "@/lib/qualification/contact-preference";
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
      question: "Tell me about your product.",
      kind: "answer",
      orgId: "org-1",
      isKnowledgeAnswer: true,
      state: state({ email: "allowed", phone: "declined", whatsapp: "declined", noContact: false }),
      deferPersistence: true,
    });
    expect(result.text).toMatch(/email/i);
    expect(result.text).not.toMatch(/whatsapp|mobile number/i);
  });
});
