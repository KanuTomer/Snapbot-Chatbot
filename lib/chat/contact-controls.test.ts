import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCachedAnswer: vi.fn(),
  searchSimilarChunks: vi.fn(),
  extractOrgContactInfo: vi.fn(),
}));

vi.mock("@/lib/chat/answer-cache", () => ({
  getCachedAnswer: mocks.getCachedAnswer,
  scheduleCachedAnswer: vi.fn(),
}));
vi.mock("@/lib/rag/search", () => ({ searchSimilarChunks: mocks.searchSimilarChunks }));
vi.mock("@/lib/chat/contact-from-knowledge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/contact-from-knowledge")>()),
  extractOrgContactInfo: mocks.extractOrgContactInfo,
}));
// The deployed configuration: replies go through the turn classifier.
vi.mock("@/lib/chat/orchestrator-flag", () => ({
  isConversationOrchestratorEnabled: () => true,
}));

import { executeChatAnswer } from "@/lib/chat/answer";
import { resolveAssistantSettings } from "@/lib/chat/assistant-settings";
import { whatsappHref } from "@/lib/chat/contact-links";
import { EMPTY_CONVERSATION_MEMORY } from "@/lib/chat/conversation-memory";
import { conversationStateFrom } from "@/lib/chat/runtime-context";
import { withPrimaryContact } from "@/lib/chat/contact-from-knowledge";
import { DEFAULT_REPLY_MESSAGES } from "@/lib/chat/reply-messages";
import {
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  EMPTY_ORG_ASSISTANT_SETTINGS,
  orgAssistantSettingsSchema,
  type OrgAssistantSettings,
} from "@/lib/validations/assistant-settings";

const KNOWLEDGE_CONTACT = {
  emails: ["sales@brochure.example"],
  phones: ["9123456780"],
  tollFree: ["1800 123 4567"],
};

function settingsWith(org: Partial<OrgAssistantSettings>) {
  return resolveAssistantSettings(DEFAULT_PLATFORM_ASSISTANT_SETTINGS, {
    ...EMPTY_ORG_ASSISTANT_SETTINGS,
    ...org,
  });
}

function ask(question: string, org: Partial<OrgAssistantSettings> = {}) {
  return executeChatAnswer("org-1", question, {
    apiKey: "test-key",
    assistantSettings: settingsWith(org),
    conversationState: conversationStateFrom({}),
    conversationMemory: EMPTY_CONVERSATION_MEMORY,
    history: { source: "dashboard" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCachedAnswer.mockResolvedValue(null);
  // No chunks: the answer is a no-answer, so no Gemini call is made.
  mocks.searchSimilarChunks.mockResolvedValue([]);
  mocks.extractOrgContactInfo.mockResolvedValue({
    contact: KNOWLEDGE_CONTACT,
    pagesScanned: 1,
    cached: false,
  });
});

describe("no-answer contact list", () => {
  it("lists configured contacts first, then the knowledge's, and tells clients to show them", async () => {
    const { response } = await ask("What is the payload?", {
      primaryPhone: "+91 90000 12345",
      primaryWhatsapp: "+91 90000 12345",
      extraContacts: [{ kind: "phone", value: "+91 90000 67890", label: "Riverside showroom" }],
    });

    expect(response.contact).toEqual({
      emails: ["sales@brochure.example"],
      phones: ["+91 90000 12345", "+91 90000 67890", "9123456780"],
      tollFree: ["1800 123 4567"],
      whatsapp: ["+91 90000 12345"],
      labels: { "+91 90000 67890": "Riverside showroom" },
    });
    expect(response.showContactBlock).toBe(true);
  });

  it("skips the knowledge scan with 'only my contacts'", async () => {
    const { response } = await ask("What is the payload?", {
      primaryPhone: "+91 90000 12345",
      primaryEmail: "enquiry@example.com",
      contactSource: "configured_only",
    });

    expect(mocks.extractOrgContactInfo).not.toHaveBeenCalled();
    expect(response.contact).toEqual({
      emails: ["enquiry@example.com"],
      phones: ["+91 90000 12345"],
      tollFree: [],
    });
  });

  it("shows the list even when the no-answer wording mentions WhatsApp and email", async () => {
    const { response } = await ask("What is the payload?", {
      primaryPhone: "+91 90000 12345",
      messages: {
        noAnswerCall: { en: "Call {contact}, WhatsApp us or email us." },
      },
    });

    expect(response.answer).toContain("WhatsApp");
    expect(response.showContactBlock).toBe(true);
  });

  it("sends no list when there are no contacts at all", async () => {
    mocks.extractOrgContactInfo.mockResolvedValue({
      contact: { emails: [], phones: [], tollFree: [] },
      pagesScanned: 0,
      cached: false,
    });
    const { response } = await ask("What is the payload?");

    expect(response.contact).toBeUndefined();
    expect(response.showContactBlock).toBe(false);
  });
});

describe("greeting", () => {
  it.each(["hi", "Hello!", "hey there", "namaste ji", "Good morning", "नमस्ते"])(
    "answers %j with the greeting, without searching",
    async (message) => {
      const { response } = await ask(message);
      expect(Object.values(DEFAULT_REPLY_MESSAGES.greeting)).toContain(response.answer);
      expect(mocks.searchSimilarChunks).not.toHaveBeenCalled();
    }
  );

  it("uses the org's greeting wording", async () => {
    const { response } = await ask("hi", { messages: { greeting: { en: "Welcome to Acme!" } } });
    expect(response.answer).toBe("Welcome to Acme!");
  });

  it("still answers thanks with the thanks/OK message", async () => {
    const { response } = await ask("thanks");
    expect(response.answer).toBe(DEFAULT_REPLY_MESSAGES.generalAck.en);
  });

  it("searches when a greeting comes with a question", async () => {
    await ask("hi, where is your showroom?");
    expect(mocks.searchSimilarChunks).toHaveBeenCalled();
  });
});

describe("suggested-FAQ chip", () => {
  const FAQ_ANSWER = "Our showroom is in Riverside, open 10am to 7pm.";

  function askFromChip(question: string) {
    return executeChatAnswer("org-1", question, {
      apiKey: "test-key",
      assistantSettings: settingsWith({}),
      conversationState: conversationStateFrom({}),
      conversationMemory: EMPTY_CONVERSATION_MEMORY,
      history: { source: "dashboard" },
      faqAnswer: FAQ_ANSWER,
    });
  }

  it("replies with the stored answer without searching", async () => {
    const deltas: string[] = [];
    const result = await executeChatAnswer("org-1", "Where is your showroom?", {
      apiKey: "test-key",
      assistantSettings: settingsWith({}),
      conversationState: conversationStateFrom({}),
      conversationMemory: EMPTY_CONVERSATION_MEMORY,
      history: { source: "dashboard" },
      faqAnswer: FAQ_ANSWER,
      onDelta: (text) => deltas.push(text),
    });

    expect(result.response.answer).toBe(FAQ_ANSWER);
    expect(deltas.join("")).toBe(FAQ_ANSWER);
    expect(result.timings.classification).toBe("faq");
    expect(mocks.searchSimilarChunks).not.toHaveBeenCalled();
  });

  it("keeps the turn for chat memory like any other reply", async () => {
    const result = await askFromChip("Where is your showroom?");
    expect(result.postprocess.question).toBe("Where is your showroom?");
    expect(result.postprocess.response.answer).toBe(FAQ_ANSWER);
  });
});

describe("withPrimaryContact", () => {
  it("never drops configured entries to the limit of three", () => {
    const merged = withPrimaryContact(
      { emails: [], phones: ["9000000001", "9000000002"], tollFree: [] },
      {
        phone: "9111111111",
        extra: [
          { kind: "phone", value: "9222222222", label: null },
          { kind: "phone", value: "9333333333", label: null },
          { kind: "phone", value: "9444444444", label: null },
        ],
      }
    );
    expect(merged.phones).toEqual(["9111111111", "9222222222", "9333333333", "9444444444"]);
  });

  it("dedupes a configured number written differently in the knowledge", () => {
    const merged = withPrimaryContact(
      { emails: [], phones: ["9000012345"], tollFree: [] },
      { phone: "+91 90000 12345" }
    );
    expect(merged.phones).toEqual(["+91 90000 12345"]);
  });
});

describe("whatsappHref", () => {
  it.each([
    ["+91 90000 12345", "https://wa.me/919000012345"],
    ["9000012345", "https://wa.me/919000012345"],
    ["09000012345", "https://wa.me/919000012345"],
    ["+44 20 7946 0958", "https://wa.me/442079460958"],
  ])("links %s", (number, href) => {
    expect(whatsappHref(number)).toBe(href);
  });
});

describe("contact settings validation", () => {
  const validate = (org: Record<string, unknown>) =>
    orgAssistantSettingsSchema.safeParse({ ...EMPTY_ORG_ASSISTANT_SETTINGS, ...org });

  it("accepts labelled contacts and stores an empty list as null", () => {
    const parsed = validate({
      primaryWhatsapp: "+91 90000 12345",
      extraContacts: [
        { kind: "whatsapp", value: "+91 90000 67890", label: "Riverside showroom" },
        { kind: "email", value: "service@example.com", label: "" },
      ],
      contactSource: "configured_only",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.extraContacts?.[1].label).toBeNull();
    expect(validate({ extraContacts: [] }).data?.extraContacts).toBeNull();
  });

  it("rejects bad numbers and emails, and more than five contacts", () => {
    expect(validate({ extraContacts: [{ kind: "phone", value: "call us", label: null }] }).success).toBe(false);
    expect(validate({ extraContacts: [{ kind: "email", value: "not-an-email", label: null }] }).success).toBe(false);
    expect(validate({ primaryWhatsapp: "wa.me/123" }).success).toBe(false);
    const six = Array.from({ length: 6 }, (_, i) => ({ kind: "phone", value: `98765 4321${i}`, label: null }));
    expect(validate({ extraContacts: six }).success).toBe(false);
  });
});
