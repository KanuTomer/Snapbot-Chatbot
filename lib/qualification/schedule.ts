import { usageSourceForChat } from "@/lib/ai-usage/record";
import { after } from "next/server";

import { maybeSendFastPathHotLeadNotification } from "@/lib/qualification/fast-path-notify";
import { resolveApiKey } from "@/lib/providers/resolver";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";
import { generateQualificationAnalysis } from "@/lib/qualification/gemini";
import {
  getRecentQualificationTurns,
  persistQualificationTurn,
} from "@/lib/qualification/persist";

export type QualificationScheduleInput = {
  requestId?: string;
  orgId: string;
  question: string;
  answer: string;
  history?: {
    sessionId?: string | null;
    visitorId?: string | null;
    source?: string;
  };
};

/** Durable worker entrypoint. Deterministic profile state is settled earlier. */
export async function runQualificationAnalysis(
  input: QualificationScheduleInput
): Promise<void> {
  if (!isAiQualificationEnabled()) return;

  const geminiKey = await resolveApiKey("gemini");
  const recentTurns = await getRecentQualificationTurns(
    input.orgId,
    input.history?.visitorId,
    input.history?.sessionId
  );
  const { analysis, model } = await generateQualificationAnalysis(
    {
      question: input.question,
      answer: input.answer,
      recentTurns,
    },
    geminiKey,
    { orgId: input.orgId, kind: "qualification", source: usageSourceForChat(input.history) }
  );

  const turnId = await persistQualificationTurn({
    requestId: input.requestId,
    orgId: input.orgId,
    question: input.question,
    answer: input.answer,
    analysis,
    analysisModel: model,
    sessionId: input.history?.sessionId,
    visitorId: input.history?.visitorId,
    updateProfile: false,
  });
  if (!turnId) throw new Error("Qualification analysis was not persisted");

  if (input.history?.visitorId) {
    try {
      await maybeSendFastPathHotLeadNotification({
        orgId: input.orgId,
        visitorId: input.history.visitorId,
        sessionId: input.history?.sessionId,
        analysis,
      });
    } catch (fastPathError) {
      console.error("[qualification] fast-path notify failed", fastPathError);
    }
  }
}

export function scheduleQualificationAnalysis(
  input: QualificationScheduleInput
): void {
  if (!isAiQualificationEnabled()) return;

  after(async () => {
    try {
      await runQualificationAnalysis(input);
    } catch (error) {
      console.error("[qualification] schedule failed", error);
    }
  });
}
