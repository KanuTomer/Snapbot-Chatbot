export type ChatLanguage = "en" | "hi" | "hinglish";

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_RE = /[a-zA-Z]/;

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
  "dost",
  "kitna",
  "kitne",
  "kaun",
  "kaunsa",
];

function hasRomanizedHinglish(text: string): boolean {
  const lower = text.toLowerCase();
  const words = lower.split(/[\s,.!?;:'"()[\]{}\-–—]+/);
  let matchCount = 0;
  for (const word of words) {
    if (word && HINGLISH_TOKENS.includes(word)) {
      matchCount++;
      if (matchCount >= 1) return true;
    }
  }
  return false;
}

export function detectLanguage(
  question: string,
  browserLocale = "en"
): ChatLanguage {
  const trimmed = question.trim();
  if (!trimmed) {
    return browserLocale.toLowerCase().startsWith("hi") ? "hi" : "en";
  }

  const hasDevanagari = DEVANAGARI_RE.test(trimmed);
  const hasLatin = LATIN_RE.test(trimmed);

  if (hasDevanagari && hasLatin) return "hinglish";
  if (hasDevanagari) return "hi";
  if (hasRomanizedHinglish(trimmed)) return "hinglish";
  if (browserLocale.toLowerCase().startsWith("hi")) return "hi";

  return "en";
}

const NO_ANSWER_MESSAGES: Record<ChatLanguage, string> = {
  en: "I don't have that detail handy right now. Share your name, email, and WhatsApp number—we'll get back to you soon.",
  hi: "इस समय मेरे पास वह जानकारी तैयार नहीं है। कृपया अपना नाम, ईमेल और व्हाट्सऐप नंबर बताएं—हम जल्द आपसे संपर्क करेंगे।",
  hinglish:
    "Abhi mere paas woh detail ready nahi hai. Apna name, email aur WhatsApp number share kariye—hum jaldi aapse contact karenge.",
};

const LEAD_CAPTURE_MESSAGES: Record<ChatLanguage, string> = {
  en: "I don't have that exact detail ready on my side yet. If you share your name, email, and WhatsApp or mobile number, our team can follow up with the right info shortly.",
  hi: "मेरे पास अभी वह सटीक जानकारी तैयार नहीं है। अगर आप अपना नाम, ईमेल और व्हाट्सऐप या मोबाइल नंबर बता दें, तो हमारी टीम जल्द सही जानकारी के साथ आपसे संपर्क कर सकती है।",
  hinglish:
    "Mere paas abhi woh exact detail ready nahi hai. Agar aap apna name, email aur WhatsApp ya mobile number share kar do, to hamari team jaldi sahi info ke saath aapse follow-up kar sakti hai.",
};

const CONTACT_HEADINGS: Record<ChatLanguage, string> = {
  en: "Or reach us directly:",
  hi: "या सीधे हमसे संपर्क करें:",
  hinglish: "Ya seedhe humse contact karein:",
};

const GENERIC_CONTACT_FALLBACK: Record<ChatLanguage, string> = {
  en: "Share your name, email, and WhatsApp number above—we'll contact you soon.",
  hi: "ऊपर अपना नाम, ईमेल और व्हाट्सऐप नंबर बताएं—हम जल्द संपर्क करेंगे।",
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

export function getNoAnswerMessage(language: ChatLanguage): string {
  return NO_ANSWER_MESSAGES[language];
}

export function getLeadCaptureMessage(language: ChatLanguage): string {
  return LEAD_CAPTURE_MESSAGES[language];
}

export function getLeadFieldAck(
  language: ChatLanguage,
  field: string
): string {
  const labels: Record<string, Record<ChatLanguage, string>> = {
    phone: {
      en: "Thanks! I've noted your WhatsApp/mobile number.",
      hi: "धन्यवाद! मैंने आपका व्हाट्सऐप/मोबाइल नंबर नोट कर लिया है।",
      hinglish: "Thanks! Maine aapka WhatsApp/mobile number note kar liya hai.",
    },
    email: {
      en: "Thanks! I've saved your email.",
      hi: "धन्यवाद! मैंने आपका ईमेल सेव कर लिया है।",
      hinglish: "Thanks! Maine aapka email save kar liya hai.",
    },
    name: {
      en: "Nice to meet you — thanks for sharing your name.",
      hi: "आपसे मिलकर अच्छा लगा — नाम बताने के लिए धन्यवाद।",
      hinglish: "Aapse milke accha laga — naam share karne ke liye thanks.",
    },
    company: {
      en: "Got it — thanks for sharing your company.",
      hi: "समझ गया — कंपनी बताने के लिए धन्यवाद।",
      hinglish: "Samajh gaya — company share karne ke liye thanks.",
    },
    budget: {
      en: "Thanks — I've noted your budget range.",
      hi: "धन्यवाद — मैंने आपका बजट नोट कर लिया है।",
      hinglish: "Thanks — maine aapka budget note kar liya hai.",
    },
    timeline: {
      en: "Thanks — I've noted your timeline.",
      hi: "धन्यवाद — मैंने आपकी टाइमलाइन नोट कर ली है।",
      hinglish: "Thanks — maine aapki timeline note kar li hai.",
    },
    team_size: {
      en: "Thanks — I've noted your team size.",
      hi: "धन्यवाद — मैंने आपकी टीम साइज़ नोट कर ली है।",
      hinglish: "Thanks — maine aapki team size note kar li hai.",
    },
    default: {
      en: "Thanks — I've noted that.",
      hi: "धन्यवाद — मैंने यह नोट कर लिया है।",
      hinglish: "Thanks — maine yeh note kar liya hai.",
    },
  };

  const set = labels[field] ?? labels.default;
  return set[language];
}

export function getClarificationReply(language: ChatLanguage): string {
  switch (language) {
    case "hi":
      return "बिल्कुल — इससे हमारी टीम आपको सही जानकारी जल्दी भेज पाती है। जब आप सहज हों तब शेयर करें।";
    case "hinglish":
      return "Bilkul — isse humari team aapko sahi details jaldi bhej sakti hai. Jab comfortable ho tab share kariye.";
    default:
      return "Of course — it helps our team get you the right details faster. Share whenever you're comfortable.";
  }
}

export function getGeneralAck(language: ChatLanguage): string {
  switch (language) {
    case "hi":
      return "ठीक है! अगर और कुछ पूछना हो तो बताएं।";
    case "hinglish":
      return "Theek hai! Aur kuch poochna ho to bataiye.";
    default:
      return "Sounds good! Let me know if you have any other questions.";
  }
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
