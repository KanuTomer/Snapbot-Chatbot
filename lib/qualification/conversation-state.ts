import { after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatLanguage } from "@/lib/chat/language";
import type {
  ExtractedField,
  LeadField,
} from "@/lib/qualification/extract";
import { toE164 } from "@/lib/qualification/phone";
import {
  DEFAULT_CONTACT_PREFERENCE,
  parseContactPreference,
  type ContactPreference,
} from "@/lib/qualification/contact-preference";

export type ConversationStage =
  | "discovery"
  | "technical_discussion"
  | "pricing"
  | "qualification"
  | "closing";

export type PendingIntent = {
  field: LeadField | "demo";
  question: string;
  askedAt: string;
  attempts: number;
  ignoredCount: number;
  source: "follow_up" | "no_answer_capture";
  expiresAt: string;
};

export type ConversationState = {
  visitorId: string | null;
  profile: {
    name: string | null;
    email: string | null;
    phone: string | null;
    phoneE164: string | null;
    company: string | null;
    team_size: string | null;
    budget: string | null;
    timeline: string | null;
    use_case: string | null;
    current_solution: string | null;
    profile_completeness: number;
  } | null;
  pendingIntent: PendingIntent | null;
  conversationLanguage: ChatLanguage | null;
  conversationStage: ConversationStage | null;
  qualificationIgnoredCount: number;
  contactPreference: ContactPreference;
};

const PENDING_TTL_MS = 45 * 60 * 1000;
const MAX_IGNORES = 2;

function parsePending(raw: unknown): PendingIntent | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.field !== "string" || typeof obj.question !== "string") {
    return null;
  }
  const expiresAt =
    typeof obj.expiresAt === "string"
      ? obj.expiresAt
      : new Date(Date.now() + PENDING_TTL_MS).toISOString();
  if (new Date(expiresAt).getTime() < Date.now()) return null;

  return {
    field: obj.field as PendingIntent["field"],
    question: obj.question,
    askedAt:
      typeof obj.askedAt === "string"
        ? obj.askedAt
        : new Date().toISOString(),
    attempts: typeof obj.attempts === "number" ? obj.attempts : 1,
    ignoredCount: typeof obj.ignoredCount === "number" ? obj.ignoredCount : 0,
    source:
      obj.source === "no_answer_capture" ? "no_answer_capture" : "follow_up",
    expiresAt,
  };
}

export function buildPendingIntent(input: {
  field: PendingIntent["field"];
  question: string;
  source?: PendingIntent["source"];
  previous?: PendingIntent | null;
}): PendingIntent {
  const now = Date.now();
  return {
    field: input.field,
    question: input.question,
    askedAt: new Date(now).toISOString(),
    attempts: (input.previous?.attempts ?? 0) + 1,
    ignoredCount: input.previous?.ignoredCount ?? 0,
    source: input.source ?? "follow_up",
    expiresAt: new Date(now + PENDING_TTL_MS).toISOString(),
  };
}

export async function loadConversationState(input: {
  orgId: string;
  visitorId?: string | null;
  sessionId?: string | null;
}): Promise<ConversationState> {
  const empty: ConversationState = {
    visitorId: input.visitorId ?? null,
    profile: null,
    pendingIntent: null,
    conversationLanguage: null,
    conversationStage: null,
    qualificationIgnoredCount: 0,
    contactPreference: { ...DEFAULT_CONTACT_PREFERENCE },
  };

  if (!input.visitorId) {
    // Fallback: derive pending from last bot message QQ
    if (input.sessionId) {
      try {
        const admin = createAdminClient();
        const { data } = await admin
          .from("chat_messages")
          .select("content")
          .eq("session_id", input.sessionId)
          .eq("message_type", "answer")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const match = data?.content?.match(/Quick question:\s*(.+)$/i);
        if (match?.[1]) {
          empty.pendingIntent = buildPendingIntent({
            field: "phone",
            question: match[1].trim(),
            source: "follow_up",
          });
        }
      } catch {
        // ignore
      }
    }
    return empty;
  }

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("visitor_profiles")
      .select(
        "name, email, phone, phone_e164, company, team_size, budget, timeline, use_case, current_solution, profile_completeness, pending_intent, conversation_language, conversation_stage, qualification_ignored_count, contact_preferences"
      )
      .eq("organization_id", input.orgId)
      .eq("visitor_id", input.visitorId)
      .maybeSingle();

    if (!data) return empty;

    return {
      visitorId: input.visitorId,
      profile: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        phoneE164: data.phone_e164,
        company: data.company,
        team_size: data.team_size,
        budget: data.budget,
        timeline: data.timeline,
        use_case: data.use_case,
        current_solution: data.current_solution,
        profile_completeness: data.profile_completeness,
      },
      pendingIntent: parsePending(data.pending_intent),
      conversationLanguage: (data.conversation_language as ChatLanguage) || null,
      conversationStage: (data.conversation_stage as ConversationStage) || null,
      qualificationIgnoredCount: data.qualification_ignored_count ?? 0,
      contactPreference: parseContactPreference(data.contact_preferences),
    };
  } catch {
    return empty;
  }
}

function completenessScore(fields: Record<string, unknown>) {
  const keys = [
    "name",
    "email",
    "phone",
    "company",
    "country",
    "team_size",
    "budget",
    "timeline",
    "industry",
    "use_case",
    "current_solution",
    "decision_maker",
    "demo_preference",
  ];
  const filled = keys.filter((k) => Boolean(fields[k])).length;
  return Math.round((filled / keys.length) * 100);
}

const MIN_OVERWRITE_CONFIDENCE = 0.55;

export async function mergeExtractedFields(input: {
  orgId: string;
  visitorId?: string | null;
  extracted: ExtractedField[];
  language?: ChatLanguage | null;
  stage?: ConversationStage | null;
  pendingIntent?: PendingIntent | null;
  clearPending?: boolean;
  bumpIgnored?: boolean;
  contactPreference?: ContactPreference;
}): Promise<void> {
  if (!input.visitorId) return;
  if (
    input.extracted.length === 0 &&
    !input.clearPending &&
    !input.bumpIgnored &&
    !input.pendingIntent &&
    !input.language &&
    !input.stage &&
    !input.contactPreference
  ) {
    return;
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: existing } = await admin
    .from("visitor_profiles")
    .select("*")
    .eq("organization_id", input.orgId)
    .eq("visitor_id", input.visitorId)
    .maybeSingle();

  const next: Record<string, string | null | undefined> = {
    name: existing?.name ?? null,
    email: existing?.email ?? null,
    phone: existing?.phone ?? null,
    company: existing?.company ?? null,
    team_size: existing?.team_size ?? null,
    budget: existing?.budget ?? null,
    timeline: existing?.timeline ?? null,
    use_case: existing?.use_case ?? null,
    current_solution: existing?.current_solution ?? null,
  };

  for (const item of input.extracted) {
    const key = item.field === "demo" ? null : item.field;
    if (!key || !(key in next)) continue;
    const current = next[key];
    if (current && item.confidence < MIN_OVERWRITE_CONFIDENCE) continue;
    if (!current || item.confidence >= MIN_OVERWRITE_CONFIDENCE) {
      next[key] = item.value;
    }
  }

  let pending = input.clearPending
    ? null
    : (input.pendingIntent ?? parsePending(existing?.pending_intent) ?? null);

  let ignored = existing?.qualification_ignored_count ?? 0;
  if (input.bumpIgnored && pending) {
    pending = {
      ...pending,
      ignoredCount: pending.ignoredCount + 1,
      attempts: pending.attempts + 1,
    };
    ignored += 1;
    if (pending.ignoredCount >= MAX_IGNORES) {
      pending = null;
    }
  }

  const payload = {
    organization_id: input.orgId,
    visitor_id: input.visitorId,
    name: next.name ?? null,
    email: next.email ?? null,
    phone: next.phone ?? null,
    phone_e164: next.phone ? toE164(next.phone) : (existing?.phone_e164 ?? null),
    company: next.company ?? null,
    country: existing?.country ?? null,
    team_size: next.team_size ?? null,
    budget: next.budget ?? null,
    timeline: next.timeline ?? null,
    industry: existing?.industry ?? null,
    use_case: next.use_case ?? null,
    current_solution: next.current_solution ?? null,
    decision_maker: existing?.decision_maker ?? null,
    demo_preference: existing?.demo_preference ?? null,
    last_intent: existing?.last_intent ?? null,
    last_sentiment: existing?.last_sentiment ?? null,
    last_buying_stage: existing?.last_buying_stage ?? null,
    last_interest_level: existing?.last_interest_level ?? null,
    profile_completeness: Math.max(
      completenessScore(next),
      existing?.profile_completeness ?? 0
    ),
    pending_intent: pending,
    conversation_language:
      input.language ?? existing?.conversation_language ?? null,
    conversation_stage: input.stage ?? existing?.conversation_stage ?? null,
    qualification_ignored_count: ignored,
    contact_preferences: input.contactPreference ?? existing?.contact_preferences ?? DEFAULT_CONTACT_PREFERENCE,
    updated_at: now,
  };

  const { error } = await admin
    .from("visitor_profiles")
    .upsert(payload, { onConflict: "organization_id,visitor_id" });

  if (error) {
    console.error("[conversation-state] upsert failed", error);
  }
}

export function applyConversationChanges(
  state: ConversationState,
  input: {
    extracted: ExtractedField[];
    language?: ChatLanguage | null;
    stage?: ConversationStage | null;
    clearPending?: boolean;
    bumpIgnored?: boolean;
    pendingIntent?: PendingIntent | null;
    contactPreference?: ContactPreference;
  }
): ConversationState {
  const profile = state.profile
    ? { ...state.profile }
    : {
        name: null,
        email: null,
        phone: null,
        phoneE164: null,
        company: null,
        team_size: null,
        budget: null,
        timeline: null,
        use_case: null,
        current_solution: null,
        profile_completeness: 0,
      };

  for (const item of input.extracted) {
    if (item.field === "demo" || !(item.field in profile)) continue;
    const key = item.field as keyof typeof profile;
    if (key === "profile_completeness") continue;
    const current = profile[key];
    if (!current || item.confidence >= MIN_OVERWRITE_CONFIDENCE) {
      profile[key] = item.value as never;
    }
  }

  profile.profile_completeness = Math.max(
    profile.profile_completeness,
    completenessScore(profile)
  );
  profile.phoneE164 = profile.phone ? toE164(profile.phone) : null;

  let pendingIntent = input.clearPending
    ? null
    : (input.pendingIntent ?? state.pendingIntent);
  let qualificationIgnoredCount = state.qualificationIgnoredCount;
  if (input.bumpIgnored && pendingIntent) {
    pendingIntent = {
      ...pendingIntent,
      ignoredCount: pendingIntent.ignoredCount + 1,
      attempts: pendingIntent.attempts + 1,
    };
    qualificationIgnoredCount += 1;
    if (pendingIntent.ignoredCount >= MAX_IGNORES) pendingIntent = null;
  }

  return {
    ...state,
    profile,
    pendingIntent,
    conversationLanguage: input.language ?? state.conversationLanguage,
    conversationStage: input.stage ?? state.conversationStage,
    qualificationIgnoredCount,
    contactPreference: input.contactPreference ?? state.contactPreference,
  };
}

export function scheduleConversationStateMerge(
  input: Parameters<typeof mergeExtractedFields>[0]
): void {
  after(async () => {
    try {
      await mergeExtractedFields(input);
    } catch (error) {
      console.error("[conversation-state] deferred merge failed", error);
    }
  });
}

export async function setPendingIntent(input: {
  orgId: string;
  visitorId?: string | null;
  pending: PendingIntent;
  language?: ChatLanguage | null;
  stage?: ConversationStage | null;
}): Promise<void> {
  if (!input.visitorId) return;
  await mergeExtractedFields({
    orgId: input.orgId,
    visitorId: input.visitorId,
    extracted: [],
    pendingIntent: input.pending,
    language: input.language,
    stage: input.stage,
  });
}

export function inferConversationStage(
  question: string,
  current: ConversationStage | null
): ConversationStage {
  const text = question.toLowerCase();
  if (/\b(price|pricing|cost|plan|subscribe|budget)\b/.test(text)) {
    return "pricing";
  }
  if (
    /\b(api|integrat|architect|technical|feature|stack|sdk|security)\b/.test(
      text
    )
  ) {
    return "technical_discussion";
  }
  if (/\b(demo|book|call|meeting|contact|email|whatsapp)\b/.test(text)) {
    return "qualification";
  }
  if (/\b(buy|purchase|sign up|get started|close)\b/.test(text)) {
    return "closing";
  }
  return current ?? "discovery";
}

export { MAX_IGNORES };
