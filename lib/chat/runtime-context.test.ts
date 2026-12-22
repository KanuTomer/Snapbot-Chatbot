import { describe, expect, it } from "vitest";

import {
  ChatPreparationError,
  conversationStateFrom,
  parsePreparedWidgetChat,
} from "@/lib/chat/runtime-context";
import { DEFAULT_CONTACT_PREFERENCE } from "@/lib/qualification/contact-preference";

describe("conversationStateFrom", () => {
  it("fills the dashboard's empty state, including the contact preference", () => {
    expect(conversationStateFrom({})).toEqual({
      visitorId: null,
      profile: null,
      pendingIntent: null,
      conversationLanguage: null,
      conversationStage: null,
      qualificationIgnoredCount: 0,
      contactPreference: DEFAULT_CONTACT_PREFERENCE,
    });
    expect(conversationStateFrom(undefined).contactPreference).toEqual(DEFAULT_CONTACT_PREFERENCE);
  });

  it("keeps the widget's state as sent", () => {
    const contactPreference = { email: "allowed", phone: "declined", whatsapp: "declined", noContact: false } as const;
    const state = conversationStateFrom({
      visitorId: "visitor-1",
      conversationLanguage: "hinglish",
      qualificationIgnoredCount: 1,
      contactPreference,
    });
    expect(state).toMatchObject({
      visitorId: "visitor-1",
      conversationLanguage: "hinglish",
      qualificationIgnoredCount: 1,
      contactPreference,
    });
  });
});

describe("parsePreparedWidgetChat", () => {
  it("accepts an RPC object", () => {
    expect(parsePreparedWidgetChat({ authorized: true, allowed: true })).toEqual({
      authorized: true,
      allowed: true,
    });
  });

  it("rejects invalid RPC output", () => {
    expect(() => parsePreparedWidgetChat(null)).toThrow(ChatPreparationError);
  });
});
