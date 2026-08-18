import type { ChatLanguage } from "@/lib/chat/language";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";
import {
  isEmailContactAllowed,
  isPhoneContactAllowed,
} from "@/lib/qualification/contact-preference";
import type { LeadField } from "@/lib/qualification/extract";
import {
  buildPendingIntent,
  type ConversationStage,
  type ConversationState,
  type PendingIntent,
  setPendingIntent,
} from "@/lib/qualification/conversation-state";

export type ComposeFollowUpOptions = {
  question: string;
  kind: "answer" | "no_answer" | "service_unavailable" | "ack" | string;
  orgId: string;
  visitorId?: string | null;
  language?: ChatLanguage;
  state?: ConversationState | null;
  /** Let the caller combine this state change with the turn's other updates. */
  deferPersistence?: boolean;
  /** When true, skip appending a blended follow-up */
  suppressFollowUp?: boolean;
  isKnowledgeAnswer?: boolean;
};

const LEAD_PRIORITY: LeadField[] = [
  "phone",
  "email",
  "name",
  "company",
  "use_case",
  "timeline",
  "budget",
  "team_size",
];

const QUESTIONS: Record<
  LeadField | "demo",
  Record<ChatLanguage, string>
> = {
  phone: {
    en: "What's the best WhatsApp or mobile number to contact you on?",
    hi: "आपका व्हाट्सऐप या मोबाइल नंबर क्या है जिससे हम संपर्क कर सकें?",
    hinglish: "Aapka best WhatsApp ya mobile number kya hai jisse hum contact kar sakein?",
  },
  email: {
    en: "What work email should we use to reach you?",
    hi: "किस वर्क ईमेल पर हम आपसे संपर्क करें?",
    hinglish: "Kaunse work email par hum aapse contact karein?",
  },
  name: {
    en: "May I have your name so we can follow up personally?",
    hi: "क्या आप अपना नाम बता सकते हैं ताकि हम व्यक्तिगत रूप से फॉलो-अप कर सकें?",
    hinglish: "Kya aap apna naam bata sakte ho taaki hum personally follow-up kar sakein?",
  },
  company: {
    en: "Which company or team are you evaluating this for?",
    hi: "आप किस कंपनी या टीम के लिए यह देख रहे हैं?",
    hinglish: "Aap kis company ya team ke liye yeh evaluate kar rahe ho?",
  },
  team_size: {
    en: "Roughly how large is the team that would use this?",
    hi: "लगभग कितनी बड़ी टीम इसका उपयोग करेगी?",
    hinglish: "Roughly kitni badi team iska use karegi?",
  },
  budget: {
    en: "What budget range are you planning for this?",
    hi: "इसके लिए आपका बजट रेंज क्या है?",
    hinglish: "Iske liye aapka budget range kya hai?",
  },
  timeline: {
    en: "What timeline are you aiming for to go live?",
    hi: "आप कब तक इसे लाइव करना चाहते हैं?",
    hinglish: "Aap kab tak isko go-live karna chahte ho?",
  },
  use_case: {
    en: "What are you mainly trying to solve with this?",
    hi: "आप मुख्य रूप से इससे क्या हल करना चाहते हैं?",
    hinglish: "Aap mainly isse kya solve karna chahte ho?",
  },
  current_solution: {
    en: "What are you using today for this workflow?",
    hi: "आज इस वर्कफ़्लो के लिए आप क्या उपयोग कर रहे हैं?",
    hinglish: "Aaj is workflow ke liye aap kya use kar rahe ho?",
  },
  demo: {
    en: "Would a short demo help? Share a preferred day or time.",
    hi: "क्या एक छोटी डेमो मदद करेगी? अपनी पसंद का दिन या समय बताएं।",
    hinglish: "Kya ek short demo help karegi? Preferred day ya time bataiye.",
  },
};

function lower(value: string): string {
  return value.toLowerCase();
}

function alreadyAsked(answer: string, question: string): boolean {
  return lower(answer).includes(lower(question));
}

function profileGaps(state?: ConversationState | null): Set<LeadField> {
  const gaps = new Set<LeadField>(LEAD_PRIORITY);
  const profile = state?.profile;
  const preference = state?.contactPreference;
  if (!isPhoneContactAllowed(preference)) gaps.delete("phone");
  if (!isEmailContactAllowed(preference)) gaps.delete("email");
  if (!profile) return gaps;

  if (profile.phone) gaps.delete("phone");
  if (profile.email) gaps.delete("email");
  if (profile.name) gaps.delete("name");
  if (profile.company) gaps.delete("company");
  if (profile.team_size) gaps.delete("team_size");
  if (profile.budget) gaps.delete("budget");
  if (profile.timeline) gaps.delete("timeline");
  if (profile.use_case) gaps.delete("use_case");
  if (profile.current_solution) gaps.delete("current_solution");

  return gaps;
}

function pickContextualField(
  question: string,
  answer: string,
  gaps: Set<LeadField>
): LeadField | "demo" | null {
  const text = `${question} ${answer}`.toLowerCase();

  if (/\b(price|pricing|cost)\b/.test(text)) {
    if (gaps.has("budget")) return "budget";
    if (gaps.has("team_size")) return "team_size";
  }
  if (/\b(demo|book a call|meeting)\b/.test(text)) {
    if (gaps.has("email")) return "email";
    if (gaps.has("phone")) return "phone";
    return "demo";
  }
  if (/\b(enterprise|organization|multi-user)\b/.test(text)) {
    if (gaps.has("company")) return "company";
    if (gaps.has("team_size")) return "team_size";
  }
  if (/\b(integrat|implement|launch|rollout|timeline)\b/.test(text)) {
    if (gaps.has("timeline")) return "timeline";
  }
  if (/\b(switch|migrate|currently)\b/.test(text) && gaps.has("current_solution")) {
    return "current_solution";
  }
  return null;
}

function shouldAskFollowUp(input: {
  kind: string;
  stage: ConversationStage | null;
  gaps: Set<LeadField>;
  suppressFollowUp?: boolean;
  isKnowledgeAnswer?: boolean;
  pending: PendingIntent | null;
  noContact?: boolean;
}): boolean {
  if (input.suppressFollowUp) return false;
  if (input.noContact) return false;
  if (input.gaps.size === 0) return false;
  if (input.pending) return false; // already waiting on an answer
  if (input.kind === "service_unavailable") return false;
  if (input.kind === "ack") return false;

  // Prefer helping during deep discussion
  if (
    (input.stage === "technical_discussion" || input.stage === "pricing") &&
    !input.gaps.has("phone") &&
    !input.gaps.has("email")
  ) {
    return false;
  }

  if (input.kind === "no_answer") {
    return input.gaps.has("phone") || input.gaps.has("email") || input.gaps.has("name");
  }

  // Only after real knowledge answers by default
  return Boolean(input.isKnowledgeAnswer);
}

function pickNextField(
  question: string,
  answer: string,
  gaps: Set<LeadField>,
  stage: ConversationStage | null
): LeadField | "demo" | null {
  const contextual = pickContextualField(question, answer, gaps);
  if (contextual) return contextual;

  for (const field of LEAD_PRIORITY) {
    if (gaps.has(field)) return field;
  }

  if (stage === "closing" || stage === "qualification") return "demo";
  return null;
}

/** Blend a soft CTA into the answer (no "Quick question:" label). */
export function blendFollowUp(
  answer: string,
  field: LeadField | "demo",
  questionText: string,
  language: ChatLanguage,
  context: { userQuestion: string; answer: string }
): string {
  const bridges: Record<LeadField | "demo", Record<ChatLanguage, string>> = {
    phone: {
      en: "If you'd like me to follow up with anything more specific,",
      hi: "अगर आप चाहें तो मैं और डिटेल के साथ फॉलो-अप कर सकता हूँ —",
      hinglish:
        "Agar aap chaaho to main aur specific details ke saath follow-up kar sakta hoon —",
    },
    email: {
      en: "Happy to send this over in writing if that helps —",
      hi: "अगर मदद हो तो मैं यह डिटेल लिखकर भी भेज सकता हूँ —",
      hinglish: "Agar help ho to main yeh details likh ke bhi bhej sakta hoon —",
    },
    name: {
      en: "Just so I can personalize the next steps,",
      hi: "ताकि अगले स्टेप्स व्यक्तिगत रहें,",
      hinglish: "Taaki next steps personal rahein,",
    },
    company: {
      en: "To tailor this to your setup,",
      hi: "आपकी सेटअप के हिसाब से बेहतर जवाब देने के लिए,",
      hinglish: "Aapki setup ke hisaab se better guide karne ke liye,",
    },
    team_size: {
      en: "To suggest the right fit,",
      hi: "सही विकल्प सुझाने के लिए,",
      hinglish: "Sahi fit suggest karne ke liye,",
    },
    budget: {
      en: "To point you to the most relevant option,",
      hi: "सबसे सही विकल्प बताने के लिए,",
      hinglish: "Sabse relevant option batane ke liye,",
    },
    timeline: {
      en: "To plan the next step realistically,",
      hi: "अगला स्टेप सही तरीके से प्लान करने के लिए,",
      hinglish: "Next step realistically plan karne ke liye,",
    },
    use_case: {
      en: "So I can focus on what matters most for you,",
      hi: "ताकि मैं उसी पर फोकस करूँ जो आपके लिए सबसे ज़रूरी है,",
      hinglish: "Taaki main usi pe focus karun jo aapke liye sabse important hai,",
    },
    current_solution: {
      en: "To compare this with what you already use,",
      hi: "आपके मौजूदा सॉल्यूशन से तुलना करने के लिए,",
      hinglish: "Aapke current solution se compare karne ke liye,",
    },
    demo: {
      en: "If a quick walkthrough would help,",
      hi: "अगर एक छोटी वॉकथ्रू मदद करे,",
      hinglish: "Agar ek short walkthrough help kare,",
    },
  };

  const text = `${context.userQuestion} ${context.answer}`.toLowerCase();
  let opener = bridges[field][language];
  if (/\b(price|pricing|cost|plan)\b/.test(text) && language === "en") {
    opener = "If helpful while you compare options,";
  } else if (
    /\b(price|pricing|cost|plan)\b/.test(text) &&
    language === "hinglish"
  ) {
    opener = "Options compare karte time agar help ho,";
  } else if (/\b(demo|meeting|call)\b/.test(text) && language === "en") {
    opener = "If you want to take this further,";
  }

  const q = questionText.trim().replace(/\?+$/, "?");
  const blendedAsk =
    language === "hi" ? q : q.charAt(0).toLowerCase() + q.slice(1);

  // Keep the knowledge answer byte-for-byte intact. The streaming route has
  // already sent it, so only an appended suffix may be added afterwards.
  return `${answer}\n\n${opener} ${blendedAsk}`;
}

/**
 * Sync progressive follow-up composer with language, priority, and throttle.
 */
export async function composeQualificationAnswer(
  answer: string,
  options: ComposeFollowUpOptions
): Promise<{ text: string; pending: PendingIntent | null }> {
  if (!isAiQualificationEnabled()) {
    return { text: answer.trim(), pending: null };
  }

  const language = options.language ?? options.state?.conversationLanguage ?? "en";
  const normalizedAnswer = answer.trim();
  const gaps = profileGaps(options.state);
  const stage = options.state?.conversationStage ?? null;
  const pending = options.state?.pendingIntent ?? null;

  if (options.kind === "no_answer") {
    if (options.state?.contactPreference.noContact) {
      return { text: normalizedAnswer, pending: null };
    }
    if (!gaps.has("phone") && !gaps.has("email") && !gaps.has("name")) {
      return { text: normalizedAnswer, pending: null };
    }
    const field = gaps.has("phone") ? "phone" : gaps.has("email") ? "email" : "name";
    const capture = `${normalizedAnswer}\n\n${QUESTIONS[field][language]}`;
    const nextPending = buildPendingIntent({
      field,
      question: QUESTIONS[field][language],
      source: "no_answer_capture",
      previous: pending,
    });
    if (options.visitorId && !options.deferPersistence) {
      await setPendingIntent({
        orgId: options.orgId,
        visitorId: options.visitorId,
        pending: nextPending,
        language,
        stage: stage ?? "qualification",
      });
    }
    return { text: capture, pending: nextPending };
  }

  if (
    !shouldAskFollowUp({
      kind: options.kind,
      stage,
      gaps,
      suppressFollowUp: options.suppressFollowUp,
      isKnowledgeAnswer: options.isKnowledgeAnswer,
      pending,
      noContact: options.state?.contactPreference.noContact,
    })
  ) {
    return { text: normalizedAnswer, pending: null };
  }

  const field = pickNextField(options.question, normalizedAnswer, gaps, stage);
  if (!field) return { text: normalizedAnswer, pending: null };

  const nextQuestion = QUESTIONS[field][language];
  if (alreadyAsked(normalizedAnswer, nextQuestion)) {
    return { text: normalizedAnswer, pending: null };
  }

  const nextPending = buildPendingIntent({
    field,
    question: nextQuestion,
    source: "follow_up",
    previous: pending,
  });

  if (options.visitorId && !options.deferPersistence) {
    await setPendingIntent({
      orgId: options.orgId,
      visitorId: options.visitorId,
      pending: nextPending,
      language,
      stage: stage ?? "qualification",
    });
  }

  return {
    text: blendFollowUp(normalizedAnswer, field, nextQuestion, language, {
      userQuestion: options.question,
      answer: normalizedAnswer,
    }),
    pending: nextPending,
  };
}
