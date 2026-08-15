import { createAdminClient } from "@/lib/supabase/admin";

import { CREDIT_COSTS } from "./constants";
import { periodStartDate } from "./period";
import { getSubscription, type SubscriptionWithPlan } from "./usage";

const REASON_LABELS: Record<string, string> = {
  send_message: "Messages",
  crawl: "Website crawls",
  resync: "Website resyncs",
  generate_faq: "FAQ generation",
  index_pages: "Pages indexed",
};

export type FeatureCreditSummary = {
  reason: string;
  label: string;
  creditsUsed: number;
  unitCost: number;
  count: number;
};

export async function getCreditBreakdownForUser(
  userId: string,
  periodStart?: Date | null
): Promise<FeatureCreditSummary[]> {
  const admin = createAdminClient();
  let query = admin
    .from("credit_transactions")
    .select("reason, amount")
    .eq("user_id", userId)
    .lt("amount", 0);

  if (periodStart) {
    query = query.gte("created_at", periodStart.toISOString());
  }

  const { data: rows } = await query;

  const totals = new Map<string, number>();
  for (const row of rows ?? []) {
    const reason = row.reason;
    totals.set(reason, (totals.get(reason) ?? 0) + Math.abs(Number(row.amount)));
  }

  return Array.from(totals.entries())
    .map(([reason, creditsUsed]) => ({
      reason,
      label: REASON_LABELS[reason] ?? reason,
      creditsUsed,
      unitCost: unitCostForReason(reason),
      count: estimateCount(reason, creditsUsed),
    }))
    .sort((a, b) => b.creditsUsed - a.creditsUsed);
}

function unitCostForReason(reason: string): number {
  switch (reason) {
    case "send_message":
      return CREDIT_COSTS.message;
    case "crawl":
      return CREDIT_COSTS.crawl;
    case "resync":
      return CREDIT_COSTS.resync;
    case "generate_faq":
      return CREDIT_COSTS.faqGeneration;
    case "index_pages":
      return CREDIT_COSTS.pageIndexed;
    default:
      return 0;
  }
}

function estimateCount(reason: string, creditsUsed: number): number {
  const unit = unitCostForReason(reason);
  if (unit <= 0) return 0;
  return Math.round(creditsUsed / unit);
}

export async function getCreditBreakdownForCurrentPeriod(
  userId: string
): Promise<FeatureCreditSummary[]> {
  const sub = await getSubscription(userId);
  const start = periodStartDate(sub);
  return getCreditBreakdownForUser(userId, start);
}

export type CreditLedgerEntry = {
  id: string;
  createdAt: string;
  reason: string;
  label: string;
  amount: number;
  balanceAfter: number;
  organizationName: string | null;
};

export async function getCreditLedgerForUser(
  userId: string,
  options: { limit?: number; periodStart?: Date | null } = {}
): Promise<CreditLedgerEntry[]> {
  const admin = createAdminClient();
  const limit = options.limit ?? 50;

  let query = admin
    .from("credit_transactions")
    .select("id, created_at, reason, amount, balance_after, organization_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (options.periodStart) {
    query = query.gte("created_at", options.periodStart.toISOString());
  }

  const { data: rows } = await query;

  const orgIds = [
    ...new Set(
      (rows ?? [])
        .map((r) => r.organization_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const orgMap = new Map<string, string>();
  if (orgIds.length > 0) {
    const { data: orgs } = await admin
      .from("organizations")
      .select("id, name")
      .in("id", orgIds);
    for (const org of orgs ?? []) {
      orgMap.set(org.id, org.name);
    }
  }

  return (rows ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    reason: row.reason,
    label: formatLedgerReason(row.reason),
    amount: Number(row.amount),
    balanceAfter: Number(row.balance_after),
    organizationName: row.organization_id
      ? orgMap.get(row.organization_id) ?? null
      : null,
  }));
}

function formatLedgerReason(reason: string): string {
  if (reason.startsWith("credit_pack:")) {
    return `Credit pack (${reason.replace("credit_pack:", "")})`;
  }
  if (reason.startsWith("renewal:")) {
    return "Plan renewal";
  }
  return REASON_LABELS[reason] ?? reason;
}

export async function getCreditLedgerForCurrentPeriod(
  userId: string,
  limit = 50
): Promise<CreditLedgerEntry[]> {
  const sub: SubscriptionWithPlan | null = await getSubscription(userId);
  const start = periodStartDate(sub);
  return getCreditLedgerForUser(userId, { limit, periodStart: start });
}
