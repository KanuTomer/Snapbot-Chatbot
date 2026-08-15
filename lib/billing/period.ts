import type { Plan, Subscription } from "@/types";

import { currentPeriod } from "./constants";

export function addBillingInterval(
  date: Date,
  interval: string = "month"
): Date {
  const result = new Date(date);
  if (interval === "year") {
    result.setUTCFullYear(result.getUTCFullYear() + 1);
  } else {
    result.setUTCMonth(result.getUTCMonth() + 1);
  }
  return result;
}

export function billingPeriodKey(
  sub: Pick<Subscription, "billing_period_start"> | null
): string {
  if (!sub?.billing_period_start) return currentPeriod();

  const start = new Date(sub.billing_period_start);
  const now = new Date();
  let periodStart = new Date(start);

  while (true) {
    const next = addBillingInterval(periodStart);
    if (next > now) {
      return periodStart.toISOString().slice(0, 10);
    }
    periodStart = next;
  }
}

export function formatBillingPeriodRange(
  sub: Pick<Subscription, "billing_period_start"> | null,
  plan?: Pick<Plan, "billing_interval"> | null
): string {
  if (!sub?.billing_period_start) {
    const now = new Date();
    return now.toLocaleString("default", { month: "long", year: "numeric" });
  }

  const start = new Date(sub.billing_period_start);
  const now = new Date();
  let periodStart = new Date(start);

  while (true) {
    const next = addBillingInterval(
      periodStart,
      plan?.billing_interval ?? "month"
    );
    if (next > now) {
      const end = new Date(next);
      end.setUTCDate(end.getUTCDate() - 1);
      return `${periodStart.toLocaleDateString()} – ${end.toLocaleDateString()}`;
    }
    periodStart = next;
  }
}

export function periodStartDate(
  sub: Pick<Subscription, "billing_period_start"> | null
): Date | null {
  if (!sub?.billing_period_start) return null;

  const key = billingPeriodKey(sub);
  if (key.includes("-") && key.length === 10) {
    return new Date(`${key}T00:00:00.000Z`);
  }
  return null;
}
