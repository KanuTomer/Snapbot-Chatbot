import { addBillingInterval } from "./period";
import type { SubscriptionWithPlan } from "./usage";

export type BillingDateVariant = "normal" | "warning" | "danger";

export type BillingDateInfo = {
  label: string;
  date: Date;
  variant: BillingDateVariant;
};

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function computeExpiresFallback(sub: SubscriptionWithPlan): Date | null {
  if (!sub.billing_period_start) return null;
  const start = new Date(sub.billing_period_start);
  if (Number.isNaN(start.getTime())) return null;
  return addBillingInterval(start, sub.plan.billing_interval ?? "month");
}

export function getSubscriptionDateInfo(
  sub: SubscriptionWithPlan | null
): BillingDateInfo | null {
  if (!sub) return null;

  switch (sub.status) {
    case "trialing": {
      const date = parseDate(sub.trial_ends_at);
      if (!date) return null;
      return { label: "Trial expires", date, variant: "warning" };
    }
    case "active": {
      const date =
        parseDate(sub.expires_at) ?? computeExpiresFallback(sub);
      if (!date) return null;
      if (sub.auto_renew) {
        return { label: "Next billing date", date, variant: "normal" };
      }
      return { label: "Plan expires", date, variant: "warning" };
    }
    case "past_due": {
      const date = parseDate(sub.grace_ends_at);
      if (!date) return null;
      return { label: "Payment due by", date, variant: "danger" };
    }
    case "cancelled": {
      const date =
        parseDate(sub.expires_at) ?? computeExpiresFallback(sub);
      if (!date) return null;
      return { label: "Access until", date, variant: "warning" };
    }
    case "expired": {
      const date =
        parseDate(sub.expires_at) ?? parseDate(sub.trial_ends_at);
      if (!date) return null;
      return { label: "Expired on", date, variant: "danger" };
    }
    default:
      return null;
  }
}

export function formatBillingDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
