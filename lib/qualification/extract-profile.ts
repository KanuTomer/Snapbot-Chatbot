import type { QualificationAnalysis } from "@/lib/qualification/schema";

const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_REGEX = /(?:\+?\d[\d\s().-]{7,}\d)/;

export type VisitorProfilePatch = {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  country?: string | null;
  team_size?: string | null;
  budget?: string | null;
  timeline?: string | null;
  industry?: string | null;
  use_case?: string | null;
  current_solution?: string | null;
  decision_maker?: string | null;
  demo_preference?: string | null;
  last_intent?: string | null;
  last_sentiment?: string | null;
  last_buying_stage?: string | null;
  last_interest_level?: string | null;
  profile_completeness?: number;
};

function clean(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function completenessScore(profile: VisitorProfilePatch): number {
  const fields = [
    profile.name,
    profile.email,
    profile.phone,
    profile.company,
    profile.country,
    profile.team_size,
    profile.budget,
    profile.timeline,
    profile.industry,
    profile.use_case,
    profile.current_solution,
    profile.decision_maker,
    profile.demo_preference,
  ];
  const filled = fields.filter(Boolean).length;
  return Math.round((filled / fields.length) * 100);
}

export function extractProfilePatch(
  question: string,
  answer: string,
  analysis: QualificationAnalysis
): VisitorProfilePatch {
  const email =
    analysis.profile.email ??
    clean(question.match(EMAIL_REGEX)?.[0]) ??
    clean(answer.match(EMAIL_REGEX)?.[0]);
  const phone =
    analysis.profile.phone ??
    clean(question.match(PHONE_REGEX)?.[0]) ??
    clean(answer.match(PHONE_REGEX)?.[0]);

  const patch: VisitorProfilePatch = {
    name: clean(analysis.profile.name),
    email,
    phone,
    company: clean(analysis.profile.company),
    country: clean(analysis.profile.country),
    team_size: clean(analysis.profile.teamSize),
    budget: clean(analysis.profile.budget),
    timeline: clean(analysis.profile.timeline),
    industry: clean(analysis.profile.industry),
    use_case: clean(analysis.profile.useCase),
    current_solution: clean(analysis.profile.currentSolution),
    decision_maker: clean(analysis.profile.decisionMaker),
    demo_preference: clean(analysis.profile.demoPreference),
    last_intent: clean(analysis.intent),
    last_sentiment: clean(analysis.sentiment),
    last_buying_stage: clean(analysis.buyingStage),
    last_interest_level: clean(analysis.interestLevel),
  };

  patch.profile_completeness = completenessScore(patch);
  return patch;
}
