import type { LeadScoreResult, QualificationAnalysis } from "@/lib/qualification/schema";

type LeadScoreInput = {
  analysis: QualificationAnalysis;
  profile: {
    email?: string | null;
    phone?: string | null;
    company?: string | null;
    country?: string | null;
    team_size?: string | null;
    budget?: string | null;
    timeline?: string | null;
    current_solution?: string | null;
    decision_maker?: string | null;
  };
  sessionCount: number;
  isReturningVisitor: boolean;
};

function addSignal(
  target: string[],
  score: { value: number },
  label: string,
  delta: number
) {
  target.push(label);
  score.value += delta;
}

export function computeLeadScore(input: LeadScoreInput): LeadScoreResult {
  const positiveSignals: string[] = [];
  const negativeSignals: string[] = [];
  const missingQualificationData: string[] = [];
  const score = { value: 0 };

  if (input.profile.email) addSignal(positiveSignals, score, "Shared email", 12);
  else missingQualificationData.push("email");

  if (input.profile.phone) addSignal(positiveSignals, score, "Shared phone", 10);
  if (input.isReturningVisitor) addSignal(positiveSignals, score, "Returning visitor", 8);
  if (input.sessionCount > 1) addSignal(positiveSignals, score, "Multiple sessions", 8);
  if (input.analysis.pricingInterest) addSignal(positiveSignals, score, "Pricing interest", 10);
  if (input.analysis.demoInterest) addSignal(positiveSignals, score, "Demo interest", 14);
  if (input.analysis.purchaseSignals.length > 0) {
    addSignal(positiveSignals, score, "Purchase intent", 12);
  }
  if (input.analysis.enterpriseSignals.length > 0) {
    addSignal(positiveSignals, score, "Enterprise signals", 8);
  }
  if (input.analysis.budgetSignals.length > 0 || input.profile.budget) {
    addSignal(positiveSignals, score, "Budget discussion", 8);
  } else {
    missingQualificationData.push("budget");
  }
  if (input.profile.timeline) addSignal(positiveSignals, score, "Defined timeline", 8);
  else missingQualificationData.push("timeline");
  if (input.profile.team_size) addSignal(positiveSignals, score, "Team size known", 5);
  else missingQualificationData.push("team_size");
  if (input.profile.company) addSignal(positiveSignals, score, "Company identified", 5);
  else missingQualificationData.push("company");
  if (input.profile.decision_maker) {
    addSignal(positiveSignals, score, "Decision maker identified", 6);
  }

  if (input.analysis.sentiment?.toLowerCase().includes("negative")) {
    addSignal(negativeSignals, score, "Negative sentiment", -8);
  }
  if (input.analysis.interestLevel?.toLowerCase().includes("low")) {
    addSignal(negativeSignals, score, "Low interest", -10);
  }
  if (input.analysis.summary?.toLowerCase().includes("just exploring")) {
    addSignal(negativeSignals, score, "Early exploration only", -6);
  }

  const clampedScore = Math.max(0, Math.min(100, score.value));
  const leadCategory =
    clampedScore <= 25
      ? "Cold"
      : clampedScore <= 50
        ? "Warm"
        : clampedScore <= 75
          ? "Hot"
          : "Very Hot";

  const confidenceBase = 0.35 + positiveSignals.length * 0.06 - negativeSignals.length * 0.03;
  const confidence = Math.max(0.2, Math.min(0.98, Number(confidenceBase.toFixed(2))));

  return {
    score: clampedScore,
    confidence,
    leadCategory,
    reason:
      positiveSignals[0]
        ? `${positiveSignals[0]}${positiveSignals[1] ? `, ${positiveSignals[1]}` : ""} drove the current score.`
        : "Limited qualification signals collected so far.",
    positiveSignals,
    negativeSignals,
    missingQualificationData,
    modelVersion: "qualification-heuristic-v1",
  };
}
