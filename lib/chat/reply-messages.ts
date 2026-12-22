import type { ChatLanguage } from "@/lib/chat/language";

/**
 * Canned reply wording. Code holds today's text as the defaults; the admin can
 * replace any message sitewide and an org can replace it again for its chat.
 */
export const REPLY_MESSAGE_KEYS = [
  "noAnswer",
  "noAnswerCall",
  "noAnswerEmail",
  "askPhoneOpener",
  "askPhoneQuestion",
  "askEmailOpener",
  "askEmailQuestion",
  "preferenceNoContact",
  "preferenceOnly",
  "preferenceExcept",
  "leadAckPhone",
  "leadAckEmail",
  "leadAckName",
  "leadAckCompany",
  "leadAckBudget",
  "leadAckTimeline",
  "leadAckTeamSize",
  "leadAckDefault",
  "clarification",
  "greeting",
  "generalAck",
] as const;

export type ReplyMessageKey = (typeof REPLY_MESSAGE_KEYS)[number];
export type ReplyMessages = Record<ReplyMessageKey, Record<ChatLanguage, string>>;
/** Stored overrides: only the messages and languages someone changed. */
export type ReplyMessageOverrides = Partial<
  Record<ReplyMessageKey, Partial<Record<ChatLanguage, string>>>
>;

export const REPLY_MESSAGE_MAX_LENGTH = 400;

export const DEFAULT_REPLY_MESSAGES: ReplyMessages = {
  noAnswer: {
    en: "I don't have that detail handy right now.",
    hi: "इस समय मेरे पास वह जानकारी तैयार नहीं है।",
    hinglish: "Abhi mere paas woh detail ready nahi hai.",
  },
  noAnswerCall: {
    en: "I don't have that detail here, but our team can help — call {contact}.",
    hi: "यह जानकारी अभी मेरे पास नहीं है, लेकिन हमारी टीम मदद कर सकती है — {contact} पर कॉल करें।",
    hinglish:
      "Yeh detail abhi mere paas nahi hai, lekin hamari team help kar sakti hai — {contact} par call karein.",
  },
  noAnswerEmail: {
    en: "I don't have that detail here, but our team can help — email {contact}.",
    hi: "यह जानकारी अभी मेरे पास नहीं है, लेकिन हमारी टीम मदद कर सकती है — {contact} पर ईमेल करें।",
    hinglish:
      "Yeh detail abhi mere paas nahi hai, lekin hamari team help kar sakti hai — {contact} par email karein.",
  },
  askPhoneOpener: {
    en: "If you'd like our sales team to call you with prices and availability,",
    hi: "अगर आप चाहें तो हमारी सेल्स टीम आपको कीमत और उपलब्धता के साथ कॉल कर सकती है —",
    hinglish:
      "Agar aap chahein to hamari sales team aapko price aur availability ke saath call kar sakti hai —",
  },
  askPhoneQuestion: {
    en: "What's the best WhatsApp or mobile number to contact you on?",
    hi: "आपका व्हाट्सऐप या मोबाइल नंबर क्या है जिससे हम संपर्क कर सकें?",
    hinglish: "Aapka best WhatsApp ya mobile number kya hai jisse hum contact kar sakein?",
  },
  askEmailOpener: {
    en: "If you'd like our sales team to send you prices and availability,",
    hi: "अगर आप चाहें तो हमारी सेल्स टीम आपको कीमत और उपलब्धता भेज सकती है —",
    hinglish:
      "Agar aap chahein to hamari sales team aapko price aur availability bhej sakti hai —",
  },
  askEmailQuestion: {
    en: "What email should we use to reach you?",
    hi: "किस ईमेल पर हम आपसे संपर्क करें?",
    hinglish: "Kaunse email par hum aapse contact karein?",
  },
  preferenceNoContact: {
    en: "Understood — we won't contact you.",
    hi: "समझ गए — हम आपसे संपर्क नहीं करेंगे।",
    hinglish: "Samajh gaye — hum aapse contact nahi karenge.",
  },
  preferenceOnly: {
    en: "Noted — we'll only contact you by {channels}.",
    hi: "ठीक है — हम आपसे केवल {channels} से संपर्क करेंगे।",
    hinglish: "Noted — hum aapse sirf {channels} se contact karenge.",
  },
  preferenceExcept: {
    en: "Noted — we won't contact you by {channels}.",
    hi: "ठीक है — हम आपसे {channels} से संपर्क नहीं करेंगे।",
    hinglish: "Noted — hum aapse {channels} se contact nahi karenge.",
  },
  leadAckPhone: {
    en: "Thanks! I've noted your WhatsApp/mobile number.",
    hi: "धन्यवाद! मैंने आपका व्हाट्सऐप/मोबाइल नंबर नोट कर लिया है।",
    hinglish: "Thanks! Maine aapka WhatsApp/mobile number note kar liya hai.",
  },
  leadAckEmail: {
    en: "Thanks! I've saved your email.",
    hi: "धन्यवाद! मैंने आपका ईमेल सेव कर लिया है।",
    hinglish: "Thanks! Maine aapka email save kar liya hai.",
  },
  leadAckName: {
    en: "Nice to meet you — thanks for sharing your name.",
    hi: "आपसे मिलकर अच्छा लगा — नाम बताने के लिए धन्यवाद।",
    hinglish: "Aapse milke accha laga — naam share karne ke liye thanks.",
  },
  leadAckCompany: {
    en: "Got it — thanks for sharing your company.",
    hi: "समझ गया — कंपनी बताने के लिए धन्यवाद।",
    hinglish: "Samajh gaya — company share karne ke liye thanks.",
  },
  leadAckBudget: {
    en: "Thanks — I've noted your budget range.",
    hi: "धन्यवाद — मैंने आपका बजट नोट कर लिया है।",
    hinglish: "Thanks — maine aapka budget note kar liya hai.",
  },
  leadAckTimeline: {
    en: "Thanks — I've noted your timeline.",
    hi: "धन्यवाद — मैंने आपकी टाइमलाइन नोट कर ली है।",
    hinglish: "Thanks — maine aapki timeline note kar li hai.",
  },
  leadAckTeamSize: {
    en: "Thanks — I've noted your team size.",
    hi: "धन्यवाद — मैंने आपकी टीम साइज़ नोट कर ली है।",
    hinglish: "Thanks — maine aapki team size note kar li hai.",
  },
  leadAckDefault: {
    en: "Thanks — I've noted that.",
    hi: "धन्यवाद — मैंने यह नोट कर लिया है।",
    hinglish: "Thanks — maine yeh note kar liya hai.",
  },
  clarification: {
    en: "Of course — it helps our team get you the right details faster. Share whenever you're comfortable.",
    hi: "बिल्कुल — इससे हमारी टीम आपको सही जानकारी जल्दी भेज पाती है। जब आप सहज हों तब शेयर करें।",
    hinglish:
      "Bilkul — isse humari team aapko sahi details jaldi bhej sakti hai. Jab comfortable ho tab share kariye.",
  },
  greeting: {
    en: "Hi! Ask me anything about our products, locations or services.",
    hi: "नमस्ते! हमारे प्रोडक्ट, लोकेशन या सेवाओं के बारे में कुछ भी पूछें।",
    hinglish: "Hi! Hamare products, locations ya services ke baare mein kuch bhi poochiye.",
  },
  generalAck: {
    en: "Sounds good! Let me know if you have any other questions.",
    hi: "ठीक है! अगर और कुछ पूछना हो तो बताएं।",
    hinglish: "Theek hai! Aur kuch poochna ho to bataiye.",
  },
};

type Placeholder = "{contact}" | "{channels}";

export type ReplyMessageMeta = {
  label: string;
  group: "No answer" | "Contact asks" | "Contact preferences" | "Lead details" | "Other";
  /** Placeholders the message must keep; no other `{…}` token is allowed. */
  placeholders: Placeholder[];
  hint?: string;
};

export const REPLY_MESSAGE_META: Record<ReplyMessageKey, ReplyMessageMeta> = {
  noAnswer: { label: "No answer, no contact known", group: "No answer", placeholders: [] },
  noAnswerCall: {
    label: "No answer, with a phone number",
    group: "No answer",
    placeholders: ["{contact}"],
    hint: "{contact} becomes the phone number.",
  },
  noAnswerEmail: {
    label: "No answer, with an email",
    group: "No answer",
    placeholders: ["{contact}"],
    hint: "{contact} becomes the email address.",
  },
  askPhoneOpener: {
    label: "Phone ask: opening",
    group: "Contact asks",
    placeholders: [],
    hint: "Added after the answer, followed by the phone question.",
  },
  askPhoneQuestion: { label: "Phone ask: question", group: "Contact asks", placeholders: [] },
  askEmailOpener: {
    label: "Email ask: opening",
    group: "Contact asks",
    placeholders: [],
    hint: "Added after the answer, followed by the email question.",
  },
  askEmailQuestion: { label: "Email ask: question", group: "Contact asks", placeholders: [] },
  preferenceNoContact: {
    label: "Visitor wants no contact",
    group: "Contact preferences",
    placeholders: [],
  },
  preferenceOnly: {
    label: "Visitor allows only some channels",
    group: "Contact preferences",
    placeholders: ["{channels}"],
    hint: "{channels} becomes e.g. \"email and WhatsApp\".",
  },
  preferenceExcept: {
    label: "Visitor declines some channels",
    group: "Contact preferences",
    placeholders: ["{channels}"],
    hint: "{channels} becomes e.g. \"phone and WhatsApp\".",
  },
  leadAckPhone: { label: "Phone number received", group: "Lead details", placeholders: [] },
  leadAckEmail: { label: "Email received", group: "Lead details", placeholders: [] },
  leadAckName: { label: "Name received", group: "Lead details", placeholders: [] },
  leadAckCompany: { label: "Company received", group: "Lead details", placeholders: [] },
  leadAckBudget: { label: "Budget received", group: "Lead details", placeholders: [] },
  leadAckTimeline: { label: "Timeline received", group: "Lead details", placeholders: [] },
  leadAckTeamSize: { label: "Team size received", group: "Lead details", placeholders: [] },
  leadAckDefault: { label: "Other detail received", group: "Lead details", placeholders: [] },
  clarification: {
    label: "Visitor asks why we need a detail",
    group: "Other",
    placeholders: [],
  },
  greeting: { label: "Visitor says hello", group: "Other", placeholders: [] },
  generalAck: { label: "Visitor says thanks or OK", group: "Other", placeholders: [] },
};

/** Problems with one message's placeholders, or an empty list when it's valid. */
export function replyMessageProblems(key: ReplyMessageKey, text: string): string[] {
  const required = REPLY_MESSAGE_META[key].placeholders;
  const found: string[] = text.match(/\{[^{}]*\}/g) ?? [];
  const problems: string[] = [];
  for (const token of found) {
    if (!required.includes(token as Placeholder)) problems.push(`can't use ${token}`);
  }
  for (const token of required) {
    if (!found.includes(token)) problems.push(`must include ${token}`);
  }
  return problems;
}

/** Defaults, then sitewide overrides, then the org's, per message and language. */
export function resolveReplyMessages(
  ...layers: Array<ReplyMessageOverrides | null | undefined>
): ReplyMessages {
  const resolved = Object.fromEntries(
    REPLY_MESSAGE_KEYS.map((key) => [key, { ...DEFAULT_REPLY_MESSAGES[key] }])
  ) as ReplyMessages;
  for (const layer of layers) {
    if (!layer) continue;
    for (const key of REPLY_MESSAGE_KEYS) {
      const byLanguage = layer[key];
      if (!byLanguage) continue;
      for (const [language, text] of Object.entries(byLanguage)) {
        if (text?.trim()) resolved[key][language as ChatLanguage] = text.trim();
      }
    }
  }
  return resolved;
}

export function renderReplyMessage(
  template: string,
  values: Partial<Record<"contact" | "channels", string>> = {}
): string {
  // Function replacers, so a `$` in a value is never read as a pattern.
  return template
    .replaceAll("{contact}", () => values.contact ?? "")
    .replaceAll("{channels}", () => values.channels ?? "");
}
