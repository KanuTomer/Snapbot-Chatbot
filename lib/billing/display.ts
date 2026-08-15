import type { Plan } from "@/types";

export function formatInr(paise: number): string {
  return paise === 0 ? "Free" : `₹${(paise / 100).toLocaleString("en-IN")}`;
}

export function formatPlanPrice(plan: Plan): string {
  if (plan.slug === "free_trial") {
    return plan.trial_days > 0
      ? `Free for ${plan.trial_days} days`
      : "Free";
  }
  return `${formatInr(plan.price_inr)}/mo`;
}

export function buildPlanFeatures(plan: Plan): string[] {
  const features = [
    `${plan.max_chatbots} chatbot${plan.max_chatbots !== 1 ? "s" : ""}`,
    `${plan.max_websites} website${plan.max_websites !== 1 ? "s" : ""}`,
    `${plan.max_messages.toLocaleString("en-IN")} messages/mo`,
    `${plan.credits_monthly.toLocaleString("en-IN")} credits/mo`,
    `${plan.max_pages.toLocaleString("en-IN")} pages indexed`,
    `${plan.max_faq_generations} FAQ generation${plan.max_faq_generations !== 1 ? "s" : ""}`,
    `${plan.max_team_members} team member${plan.max_team_members !== 1 ? "s" : ""}`,
  ];

  if (plan.allow_custom_api) {
    features.push("Bring your own Gemini API key (BYOK)");
  }
  if (plan.allow_managed_api && !plan.allow_custom_api) {
    features.push("Managed AI included");
  }
  if (plan.allow_white_label) {
    features.push("White label");
  }
  if (plan.allow_api_access) {
    features.push("API access");
  }

  return features;
}

export function planBadge(plan: Plan): "BYOK" | "Managed" | "Agency" | null {
  if (plan.slug === "agency") return "Agency";
  if (plan.allow_custom_api && !plan.allow_managed_api) return "BYOK";
  if (plan.allow_managed_api && !plan.allow_custom_api) return "Managed";
  return null;
}
