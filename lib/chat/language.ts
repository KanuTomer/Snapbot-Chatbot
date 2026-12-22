import {
  DEFAULT_REPLY_MESSAGES,
  renderReplyMessage,
  type ReplyMessageKey,
  type ReplyMessages,
} from "@/lib/chat/reply-messages";

export type ChatLanguage = "en" | "hi" | "hinglish";

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_RE = /[a-zA-Z]/;
const DEVANAGARI_CHARS_RE = /[\u0900-\u097F]/g;
const LATIN_CHARS_RE = /[a-zA-Z]/g;

const HINGLISH_TOKENS = [
  "aap",
  "aapka",
  "aapke",
  "kya",
  "hai",
  "hain",
  "nahi",
  "nahin",
  "kaise",
  "kahan",
  "kab",
  "kyun",
  "kyu",
  "mujhe",
  "mera",
  "meri",
  "hum",
  "tum",
  "yeh",
  "ye",
  "woh",
  "wo",
  "koi",
  "sab",
  "batao",
  "bataiye",
  "chahiye",
  "karna",
  "karo",
  "krna",
  "kr",
  "acha",
  "theek",
  "thik",
  "haan",
  "han",
  "ji",
  "bhai",
  "kitna",
  "kitne",
  "kaun",
  "kaunsa",
];

// Common English function words, used to keep English questions that mention
// a Hindi-named product (e.g. "Bada Dost") or a single loanword in English.
const ENGLISH_TOKENS = new Set([
  "what", "which", "who", "how", "where", "when", "why",
  "is", "are", "was", "the", "a", "an", "of", "for", "to", "in", "on", "at",
  "with", "can", "could", "do", "does", "did", "you", "your", "i", "me", "my",
  "it", "this", "that", "please", "and", "or",
]);

function scoreRomanizedWords(text: string): { hinglish: number; english: number } {
  const words = text.toLowerCase().split(/[\s,.!?;:'"()[\]{}\-–—]+/);
  let hinglish = 0;
  let english = 0;
  for (const word of words) {
    if (!word) continue;
    if (HINGLISH_TOKENS.includes(word)) hinglish++;
    else if (ENGLISH_TOKENS.has(word)) english++;
  }
  return { hinglish, english };
}

/** Two or more Hinglish words that are not outnumbered by English, or any with no English. */
function isRomanizedHinglish(score: { hinglish: number; english: number }): boolean {
  if (score.hinglish === 0) return false;
  if (score.english === 0) return true;
  return score.hinglish >= 2 && score.hinglish >= score.english;
}

export type LanguageOptions = {
  /** Product and brand names (e.g. "Bada Dost") that say nothing about the language. */
  productTerms?: string[];
  /** Languages the org answers in; anything else falls back to the default. */
  allowedLanguages?: ChatLanguage[];
  /** Used when the message gives no signal, and for languages that aren't allowed. */
  defaultLanguage?: ChatLanguage | null;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Matches `term` as a whole word or phrase, in any script, ignoring case. */
function termPattern(term: string): RegExp {
  return new RegExp(
    `(^|[^\\p{L}\\p{M}\\p{N}])${escapeRegExp(term)}(?=$|[^\\p{L}\\p{M}\\p{N}])`,
    "giu"
  );
}

function stripProductTerms(text: string, terms: string[] = []): string {
  return terms.reduce((current, term) => {
    const trimmed = term.trim();
    return trimmed ? current.replace(termPattern(trimmed), "$1 ") : current;
  }, text);
}


function detectFromText(question: string, browserLocale: string): ChatLanguage | null {
  const trimmed = question.trim();
  if (!trimmed) return browserLocale.toLowerCase().startsWith("hi") ? "hi" : null;

  const hasDevanagari = DEVANAGARI_RE.test(trimmed);
  const hasLatin = LATIN_RE.test(trimmed);

  if (hasDevanagari && hasLatin) {
    // Hindi that mentions a Latin model name (e.g. "i6") is still Hindi.
    const devanagari = trimmed.match(DEVANAGARI_CHARS_RE)?.length ?? 0;
    const latin = trimmed.match(LATIN_CHARS_RE)?.length ?? 0;
    return devanagari > latin ? "hi" : "hinglish";
  }
  if (hasDevanagari) return "hi";

  const score = scoreRomanizedWords(trimmed);
  if (isRomanizedHinglish(score)) return "hinglish";
  // Only fall back to the browser locale when the text gives no signal.
  if (score.english === 0) {
    return browserLocale.toLowerCase().startsWith("hi") ? "hi" : null;
  }

  return "en";
}

export function detectLanguage(
  question: string,
  browserLocale = "en",
  options: LanguageOptions = {}
): ChatLanguage {
  const fallback = options.defaultLanguage ?? "en";
  const detected =
    detectFromText(stripProductTerms(question, options.productTerms), browserLocale) ??
    fallback;
  const allowed = options.allowedLanguages;
  if (!allowed?.length || allowed.includes(detected)) return detected;
  return allowed.includes(fallback) ? fallback : allowed[0];
}

const LEAD_CAPTURE_MESSAGES: Record<ChatLanguage, string> = {
  en: "I don't have that exact detail ready on my side yet.",
  hi: "मेरे पास अभी वह सटीक जानकारी तैयार नहीं है।",
  hinglish:
    "Mere paas abhi woh exact detail ready nahi hai.",
};

const CONTACT_HEADINGS: Record<ChatLanguage, string> = {
  en: "Or reach us directly:",
  hi: "या सीधे हमसे संपर्क करें:",
  hinglish: "Ya seedhe humse contact karein:",
};

const GENERIC_CONTACT_FALLBACK: Record<ChatLanguage, string> = {
  en: "Share a preferred contact method only if you'd like a follow-up.",
  hi: "यदि आप फ़ॉलो-अप चाहते हैं तो अपनी पसंदीदा संपर्क विधि साझा करें।",
  hinglish:
    "Upar apna name, email aur WhatsApp number share kariye—hum jaldi contact karenge.",
};

const SERVICE_UNAVAILABLE_MESSAGES: Record<ChatLanguage, string> = {
  en: "Our chatbot is temporarily unavailable. Please try again in a few minutes.",
  hi: "हमारा चैटबॉट अस्थायी रूप से उपलब्ध नहीं है। कृपया कुछ मिनट बाद पुनः प्रयास करें।",
  hinglish:
    "Hamara chatbot abhi temporarily unavailable hai. Kuch minute baad dubara try karein.",
};

/** @deprecated Use getNoAnswerMessage(language) */
export function getUnavailableMessage(language: ChatLanguage): string {
  return getNoAnswerMessage(language);
}

export function getNoAnswerMessage(
  language: ChatLanguage,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  return messages.noAnswer[language];
}

type PreferenceLike = {
  email: "unknown" | "allowed" | "declined";
  phone: "unknown" | "allowed" | "declined";
  whatsapp: "unknown" | "allowed" | "declined";
  noContact: boolean;
};

const CHANNEL_NAMES: Record<ChatLanguage, Record<"email" | "phone" | "whatsapp", string>> = {
  en: { email: "email", phone: "phone", whatsapp: "WhatsApp" },
  hi: { email: "ईमेल", phone: "फ़ोन", whatsapp: "व्हाट्सऐप" },
  hinglish: { email: "email", phone: "phone", whatsapp: "WhatsApp" },
};

function joinChannels(names: string[], language: ChatLanguage): string {
  const and = language === "hi" ? "और" : language === "hinglish" ? "aur" : "and";
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

/** Acknowledges a stated contact preference instead of treating it as a question. */
export function getContactPreferenceAck(
  language: ChatLanguage,
  preference: PreferenceLike,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  if (preference.noContact) return messages.preferenceNoContact[language];
  const names = CHANNEL_NAMES[language];
  const channels = (["email", "phone", "whatsapp"] as const).filter(
    (channel) => preference[channel] === "allowed"
  );
  const declined = (["email", "phone", "whatsapp"] as const).filter(
    (channel) => preference[channel] === "declined"
  );
  if (channels.length > 0) {
    const list = joinChannels(channels.map((channel) => names[channel]), language);
    return renderReplyMessage(messages.preferenceOnly[language], { channels: list });
  }
  const list = joinChannels(declined.map((channel) => names[channel]), language);
  return renderReplyMessage(messages.preferenceExcept[language], { channels: list });
}

/** A no-answer that gives the visitor a next step: the business's own contact. */
export function getNoAnswerWithContact(
  language: ChatLanguage,
  contact: { kind: "phone" | "email"; value: string },
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  const template =
    contact.kind === "email" ? messages.noAnswerEmail[language] : messages.noAnswerCall[language];
  return renderReplyMessage(template, { contact: contact.value });
}

export function getLeadCaptureMessage(language: ChatLanguage): string {
  return LEAD_CAPTURE_MESSAGES[language];
}

const LEAD_FIELD_ACKS: Record<string, ReplyMessageKey> = {
  phone: "leadAckPhone",
  email: "leadAckEmail",
  name: "leadAckName",
  company: "leadAckCompany",
  budget: "leadAckBudget",
  timeline: "leadAckTimeline",
  team_size: "leadAckTeamSize",
};

export function getLeadFieldAck(
  language: ChatLanguage,
  field: string,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  const key = Object.hasOwn(LEAD_FIELD_ACKS, field) ? LEAD_FIELD_ACKS[field] : "leadAckDefault";
  return messages[key][language];
}

export function getClarificationReply(
  language: ChatLanguage,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  return messages.clarification[language];
}

export function getGreeting(
  language: ChatLanguage,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  return messages.greeting[language];
}

export function getGeneralAck(
  language: ChatLanguage,
  messages: ReplyMessages = DEFAULT_REPLY_MESSAGES
): string {
  return messages.generalAck[language];
}

export function getContactHeading(language: ChatLanguage): string {
  return CONTACT_HEADINGS[language];
}

export function getGenericContactFallback(language: ChatLanguage): string {
  return GENERIC_CONTACT_FALLBACK[language];
}

export function getServiceUnavailableMessage(language: ChatLanguage): string {
  return SERVICE_UNAVAILABLE_MESSAGES[language];
}

export function toSpeechLocale(language: ChatLanguage): string {
  switch (language) {
    case "hi":
      return "hi-IN";
    case "hinglish":
      return "en-IN";
    default:
      return "en-IN";
  }
}

export function toRecognitionLocale(language: ChatLanguage): string {
  switch (language) {
    case "hi":
    case "hinglish":
      return "hi-IN";
    default:
      return "en-IN";
  }
}

export function languageLabel(language: ChatLanguage): string {
  switch (language) {
    case "hi":
      return "Hindi";
    case "hinglish":
      return "Hinglish";
    default:
      return "English";
  }
}
