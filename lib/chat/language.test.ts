import { describe, expect, it } from "vitest";

import {
  getClarificationReply,
  getContactHeading,
  getGenericContactFallback,
  getLeadFieldAck,
  getNoAnswerMessage,
  getServiceUnavailableMessage,
} from "@/lib/chat/language";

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
