import type { Plan } from "@/types";

export function planAllowsWhiteLabel(
  plan: Pick<Plan, "allow_white_label">
): boolean {
  return plan.allow_white_label;
}

export function planAllowsApiAccess(
  plan: Pick<Plan, "allow_api_access">
): boolean {
  return plan.allow_api_access;
}
