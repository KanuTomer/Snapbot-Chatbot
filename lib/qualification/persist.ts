import { createAdminClient } from "@/lib/supabase/admin";
import { extractProfilePatch } from "@/lib/qualification/extract-profile";
import { toE164 } from "@/lib/qualification/phone";
import type { QualificationAnalysis } from "@/lib/qualification/schema";

export type PersistQualificationInput = {
  requestId?: string;
  orgId: string;
  question: string;
  answer: string;
  analysis: QualificationAnalysis;
  analysisModel: string;
  sessionId?: string | null;
  visitorId?: string | null;
  updateProfile?: boolean;
};

type RecentTurn = {
  question: string;
  answer: string;
  intent: string | null;
  sentiment: string | null;
  buyingStage: string | null;
};

export async function getRecentQualificationTurns(
  orgId: string,
  visitorId?: string | null,
  sessionId?: string | null,
  limit = 4
): Promise<RecentTurn[]> {
  const admin = createAdminClient();
  let query = admin
    .from("qualification_turns")
    .select("question_text, answer_text, intent, sentiment, buying_stage")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (visitorId) query = query.eq("visitor_id", visitorId);
  else if (sessionId) query = query.eq("session_id", sessionId);

  const { data } = await query;
  return (data ?? []).reverse().map((row) => ({
    question: row.question_text,
    answer: row.answer_text,
    intent: row.intent,
    sentiment: row.sentiment,
    buyingStage: row.buying_stage,
  }));
}

export async function persistQualificationTurn(
  input: PersistQualificationInput
): Promise<string | null> {
  const admin = createAdminClient();
  const now = new Date().toISOString();

  if (input.requestId) {
    const { data: existingRequest, error: existingRequestError } = await admin
      .from("qualification_turns")
      .select("id")
      .eq("request_id", input.requestId)
      .maybeSingle();
    if (existingRequestError) throw existingRequestError;
    if (existingRequest?.id) return existingRequest.id;
  }

  let conversationId: string | null = null;
  let questionMessageId: string | null = null;
  let answerMessageId: string | null = null;

  if (input.sessionId) {
    const { data: conversation, error: conversationError } = await admin
      .from("chat_conversations")
      .select("id")
      .eq("session_id", input.sessionId)
      .maybeSingle();
    if (conversationError) throw conversationError;
    conversationId = conversation?.id ?? null;
  }

  if (conversationId) {
    const { data: messages, error: messagesError } = await admin
      .from("chat_messages")
      .select("id, message_type, content")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(8);
    if (messagesError) throw messagesError;

    questionMessageId =
      messages?.find(
        (message) =>
          message.message_type === "question" && message.content === input.question
      )?.id ?? null;
    answerMessageId =
      messages?.find(
        (message) =>
          message.message_type === "answer" && message.content === input.answer
      )?.id ?? null;
  }

  let duplicateQuery = admin
    .from("qualification_turns")
    .select("id")
    .eq("organization_id", input.orgId)
    .eq("question_text", input.question)
    .eq("answer_text", input.answer);

  if (input.sessionId) {
    duplicateQuery = duplicateQuery.eq("session_id", input.sessionId);
  } else if (input.visitorId) {
    duplicateQuery = duplicateQuery.eq("visitor_id", input.visitorId);
  }

  const { data: duplicate, error: duplicateError } = await duplicateQuery.maybeSingle();
  if (duplicateError) throw duplicateError;

  if (duplicate?.id) return duplicate.id;

  const { data: turn, error: turnError } = await admin
    .from("qualification_turns")
    .insert({
      organization_id: input.orgId,
      request_id: input.requestId ?? null,
      visitor_id: input.visitorId ?? null,
      session_id: input.sessionId ?? null,
      conversation_id: conversationId,
      question_message_id: questionMessageId,
      answer_message_id: answerMessageId,
      question_text: input.question,
      answer_text: input.answer,
      intent: input.analysis.intent,
      sentiment: input.analysis.sentiment,
      interest_level: input.analysis.interestLevel,
      buying_stage: input.analysis.buyingStage,
      customer_problems: input.analysis.customerProblems,
      summary: input.analysis.summary,
      keywords: input.analysis.keywords,
      purchase_signals: input.analysis.purchaseSignals,
      enterprise_signals: input.analysis.enterpriseSignals,
      budget_signals: input.analysis.budgetSignals,
      demo_interest: input.analysis.demoInterest,
      pricing_interest: input.analysis.pricingInterest,
      contact_sharing_detection: input.analysis.contactSharingDetection,
      missing_lead_information: input.analysis.missingLeadInformation,
      recommended_next_question: input.analysis.recommendedNextQuestion,
      recommended_qualification_strategy:
        input.analysis.recommendedQualificationStrategy,
      analysis_model: input.analysisModel,
      created_at: now,
    })
    .select("id")
    .single();

  if (turnError || !turn) {
    throw turnError ?? new Error("Qualification turn write failed");
  }

  if (input.visitorId && input.updateProfile !== false) {
    const patch = extractProfilePatch(input.question, input.answer, input.analysis);
    const { data: existingProfile } = await admin
      .from("visitor_profiles")
      .select("*")
      .eq("organization_id", input.orgId)
      .eq("visitor_id", input.visitorId)
      .maybeSingle();

    const phoneValue = patch.phone ?? existingProfile?.phone ?? null;
    const profilePayload = {
      organization_id: input.orgId,
      visitor_id: input.visitorId,
      name: patch.name ?? existingProfile?.name ?? null,
      email: patch.email ?? existingProfile?.email ?? null,
      phone: phoneValue,
      phone_e164: phoneValue
        ? toE164(phoneValue)
        : (existingProfile?.phone_e164 ?? null),
      company: patch.company ?? existingProfile?.company ?? null,
      country: patch.country ?? existingProfile?.country ?? null,
      team_size: patch.team_size ?? existingProfile?.team_size ?? null,
      budget: patch.budget ?? existingProfile?.budget ?? null,
      timeline: patch.timeline ?? existingProfile?.timeline ?? null,
      industry: patch.industry ?? existingProfile?.industry ?? null,
      use_case: patch.use_case ?? existingProfile?.use_case ?? null,
      current_solution:
        patch.current_solution ?? existingProfile?.current_solution ?? null,
      decision_maker:
        patch.decision_maker ?? existingProfile?.decision_maker ?? null,
      demo_preference:
        patch.demo_preference ?? existingProfile?.demo_preference ?? null,
      last_intent: patch.last_intent ?? existingProfile?.last_intent ?? null,
      last_sentiment:
        patch.last_sentiment ?? existingProfile?.last_sentiment ?? null,
      last_buying_stage:
        patch.last_buying_stage ?? existingProfile?.last_buying_stage ?? null,
      last_interest_level:
        patch.last_interest_level ?? existingProfile?.last_interest_level ?? null,
      profile_completeness: Math.max(
        patch.profile_completeness ?? 0,
        existingProfile?.profile_completeness ?? 0
      ),
      updated_from_turn_id: turn.id,
      updated_at: now,
    };

    const { error: profileError } = await admin
      .from("visitor_profiles")
      .upsert(profilePayload, { onConflict: "organization_id,visitor_id" });

    if (profileError) {
      throw profileError;
    }
  }

  if (input.visitorId) {
    const { error: jobError } = await admin.from("lead_score_jobs").insert({
      organization_id: input.orgId,
      visitor_id: input.visitorId,
      session_id: input.sessionId ?? null,
      conversation_id: conversationId,
      qualification_turn_id: turn.id,
      status: "pending",
      run_after: now,
      created_at: now,
    });

    if (jobError) {
      throw jobError;
    }
  }

  return turn.id;
}
