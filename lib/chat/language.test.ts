import { describe, expect, it } from "vitest";

import {
  detectLanguage,
  getClarificationReply,
  getContactHeading,
  getGenericContactFallback,
  getLeadFieldAck,
  getNoAnswerMessage,
  getServiceUnavailableMessage,
} from "@/lib/chat/language";

describe("detectLanguage", () => {
  it.each([
    ["What is the payload of the Bada Dost i6?", "en"],
    ["Tell me about the Dost Twin Fuel", "en"],
    ["Where is the Riverside showroom?", "en"],
    ["is it available in kitne colours?", "en"],
    ["Bada Dost i6 kitne ka hai?", "hinglish"],
    ["price kya hai", "hinglish"],
    ["theek hai", "hinglish"],
    ["mujhe i6 का price batao", "hinglish"],
    ["बड़ा दोस्त i6 की कीमत क्या है?", "hi"],
    ["सर्विस सेंटर कहाँ है?", "hi"],
  ] as const)("detects %s as %s", (question, expected) => {
    expect(detectLanguage(question)).toBe(expected);
  });

  it("uses the browser locale only when the message gives no language signal", () => {
    expect(detectLanguage("", "hi-IN")).toBe("hi");
    expect(detectLanguage("Saathi?", "hi-IN")).toBe("hi");
    expect(detectLanguage("What is the price of the Saathi?", "hi-IN")).toBe("en");
    expect(detectLanguage("Saathi?", "en-IN")).toBe("en");
  });
});

describe("chat language messages", () => {
  it("returns friendly no-answer messages without knowledge-base or forced-contact wording", () => {
    expect(getNoAnswerMessage("en")).not.toContain("knowledge base");
    expect(getNoAnswerMessage("en").toLowerCase()).not.toContain("whatsapp");
    expect(getNoAnswerMessage("hi")).not.toContain("व्हाट्सऐप");
    expect(getNoAnswerMessage("hinglish").toLowerCase()).not.toContain("whatsapp");
  });

  it("returns localized contact headings and fallbacks", () => {
    expect(getContactHeading("en").toLowerCase()).toContain("reach");
    expect(getGenericContactFallback("en").toLowerCase()).toContain("preferred contact method");
    expect(getContactHeading("hi")).toContain("संपर्क");
  });

  it("returns lead field acknowledgements", () => {
    expect(getLeadFieldAck("en", "phone").toLowerCase()).toContain("noted");
    expect(getClarificationReply("en").toLowerCase()).toContain("team");
  });

  it("returns service unavailable messages for all languages", () => {
    expect(getServiceUnavailableMessage("en")).toContain("temporarily unavailable");
    expect(getServiceUnavailableMessage("hi")).toContain("उपलब्ध नहीं");
    expect(getServiceUnavailableMessage("hinglish")).toContain("unavailable");
  });
});
