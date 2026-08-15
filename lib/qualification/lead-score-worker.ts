import { createAdminClient } from "@/lib/supabase/admin";
import { isLeadScoreWorkerEnabled } from "@/lib/qualification/feature-flag";
import { computeLeadScore } from "@/lib/qualification/lead-score";
import { qualificationAnalysisSchema } from "@/lib/qualification/schema";
import { claimNotifyThenSend } from "@/lib/notifications/hot-lead";

type CronResult = {
  processed: number;
  failed: number;
  skipped: number;
};

export async function runLeadScoreWorker(batchSize = 25): Promise<CronResult> {
  if (!isLeadScoreWorkerEnabled()) {
    return { processed: 0, failed: 0, skipped: 0 };
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: jobs } = await admin
    .from("lead_score_jobs")
    .select("*")
    .in("status", ["pending", "failed"])
    .lte("run_after", now)
    .order("created_at", { ascending: true })
    .limit(batchSize);

  let processed = 0;
  let failed = 0;
  let skipped = 0;

  for (const job of jobs ?? []) {
    // Coalesce: skip if a newer pending job exists for the same visitor
    const { data: newer } = await admin
      .from("lead_score_jobs")
      .select("id")
      .eq("organization_id", job.organization_id)
      .eq("visitor_id", job.visitor_id)
      .eq("status", "pending")
      .gt("created_at", job.created_at)
      .limit(1)
      .maybeSingle();

    if (newer?.id) {
      await admin
        .from("lead_score_jobs")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          error_message: "Coalesced into newer job",
        })
        .eq("id", job.id);
      skipped += 1;
      continue;
    }

    const startedAt = new Date().toISOString();
    await admin
      .from("lead_score_jobs")
      .update({
        status: "processing",
        attempts: job.attempts + 1,
        started_at: startedAt,
        error_message: null,
      })
      .eq("id", job.id);

    try {
      const [{ data: turn }, { data: profile }, { data: sessions }, { data: visitor }] =
        await Promise.all([
          admin
            .from("qualification_turns")
            .select("*")
            .eq("id", job.qualification_turn_id)
            .single(),
          admin
            .from("visitor_profiles")
            .select("*")
            .eq("organization_id", job.organization_id)
            .eq("visitor_id", job.visitor_id)
            .maybeSingle(),
          admin
            .from("widget_sessions")
            .select("id")
            .eq("organization_id", job.organization_id)
            .eq("visitor_id", job.visitor_id),
          admin
            .from("widget_visitors")
            .select("is_returning")
            .eq("id", job.visitor_id)
            .maybeSingle(),
        ]);

      if (!turn) {
        throw new Error("Qualification turn not found");
      }

      const analysis = qualificationAnalysisSchema.parse({
        intent: turn.intent,
        sentiment: turn.sentiment,
        interestLevel: turn.interest_level,
        buyingStage: turn.buying_stage,
        customerProblems: turn.customer_problems,
        summary: turn.summary,
        keywords: turn.keywords,
        purchaseSignals: turn.purchase_signals,
        enterpriseSignals: turn.enterprise_signals,
        budgetSignals: turn.budget_signals,
        demoInterest: turn.demo_interest,
        pricingInterest: turn.pricing_interest,
        contactSharingDetection: turn.contact_sharing_detection,
        missingLeadInformation: turn.missing_lead_information,
        recommendedNextQuestion: turn.recommended_next_question,
        recommendedQualificationStrategy:
          turn.recommended_qualification_strategy,
        profile: {
          name: profile?.name ?? null,
          email: profile?.email ?? null,
          phone: profile?.phone ?? null,
          company: profile?.company ?? null,
          country: profile?.country ?? null,
          teamSize: profile?.team_size ?? null,
          budget: profile?.budget ?? null,
          timeline: profile?.timeline ?? null,
          industry: profile?.industry ?? null,
          useCase: profile?.use_case ?? null,
          currentSolution: profile?.current_solution ?? null,
          decisionMaker: profile?.decision_maker ?? null,
          demoPreference: profile?.demo_preference ?? null,
        },
      });

      const result = computeLeadScore({
        analysis,
        profile: {
          email: profile?.email,
          phone: profile?.phone,
          company: profile?.company,
          country: profile?.country,
          team_size: profile?.team_size,
          budget: profile?.budget,
          timeline: profile?.timeline,
          current_solution: profile?.current_solution,
          decision_maker: profile?.decision_maker,
        },
        sessionCount: sessions?.length ?? 0,
        isReturningVisitor: Boolean(visitor?.is_returning),
      });

      const computedAt = new Date().toISOString();

      // Carry forward notification state across the delete+insert so an
      // already-alerted lead doesn't get re-notified on every recompute.
      const { data: existingResult } = await admin
        .from("lead_score_results")
        .select("last_notified_category, last_notified_at")
        .eq("organization_id", job.organization_id)
        .eq("visitor_id", job.visitor_id)
        .maybeSingle();

      await admin
        .from("lead_score_results")
        .delete()
        .eq("organization_id", job.organization_id)
        .eq("visitor_id", job.visitor_id);

      await admin.from("lead_score_results").insert({
        organization_id: job.organization_id,
        visitor_id: job.visitor_id,
        session_id: job.session_id,
        conversation_id: job.conversation_id,
        score: result.score,
        confidence: result.confidence,
        lead_category: result.leadCategory,
        reason: result.reason,
        positive_signals: result.positiveSignals,
        negative_signals: result.negativeSignals,
        missing_qualification_data: result.missingQualificationData,
        model_version: result.modelVersion,
        last_notified_category: existingResult?.last_notified_category ?? null,
        last_notified_at: existingResult?.last_notified_at ?? null,
        computed_at: computedAt,
      });

      try {
        await claimNotifyThenSend({
          organizationId: job.organization_id,
          visitorId: job.visitor_id,
          leadCategory: result.leadCategory,
          previousNotifiedCategory: existingResult?.last_notified_category ?? null,
          score: result.score,
          confidence: result.confidence,
          reason: result.reason,
        });
      } catch (notifyError) {
        console.error("[lead-score-worker] hot lead notify failed", notifyError);
      }

      // Mirror canonical score onto chat transcript snapshots
      let conversationQuery = admin
        .from("chat_conversations")
        .update({
          lead_score_snapshot: result.score,
          updated_at: computedAt,
        })
        .eq("organization_id", job.organization_id)
        .eq("visitor_id", job.visitor_id);

      if (job.conversation_id) {
        conversationQuery = admin
          .from("chat_conversations")
          .update({
            lead_score_snapshot: result.score,
            updated_at: computedAt,
          })
          .eq("id", job.conversation_id);
      }

      await conversationQuery;

      if (job.conversation_id) {
        await admin
          .from("chat_messages")
          .update({ lead_score_snapshot: result.score })
          .eq("conversation_id", job.conversation_id)
          .eq("message_type", "answer");
      }

      await admin
        .from("lead_score_jobs")
        .update({
          status: "completed",
          completed_at: computedAt,
          error_message: null,
        })
        .eq("id", job.id);

      processed += 1;
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "Lead scoring failed";
      await admin
        .from("lead_score_jobs")
        .update({
          status: job.attempts + 1 >= 3 ? "failed" : "pending",
          run_after: new Date(Date.now() + 60_000).toISOString(),
          completed_at: new Date().toISOString(),
          error_message: message,
        })
        .eq("id", job.id);
    }
  }

  return { processed, failed, skipped };
}
