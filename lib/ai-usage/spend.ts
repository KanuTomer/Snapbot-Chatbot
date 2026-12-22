import type { AiUsageKind } from "@/lib/ai-usage/record";
import { createAdminClient } from "@/lib/supabase/admin";

export type SpendByKind = {
  kind: AiUsageKind;
  events: number;
  inputTokens: number;
  outputTokens: number;
  usd: number;
};

export type SpendDay = {
  /** IST calendar day, YYYY-MM-DD. */
  day: string;
  events: number;
  usd: number;
};

export type SpendCycle = {
  startedAt: string;
  endedAt: string;
  events: number;
  usd: number;
};

export type OrgSpendSummary = {
  /** Start of the running tracking window, or null while paused. */
  runningSince: string | null;
  lastPausedAt: string | null;
  windowCount: number;
  currentWindowUsd: number;
  trackedUsd: number;
  /** Spend recorded while tracking was paused or not yet started. */
  untrackedUsd: number;
  unpricedEvents: number;
  estimatedEvents: number;
  cycleMode: "manual" | "monthly";
  cycleDay: number;
  /** Null for a manual cycle that has never been cleared. */
  cycleStartedAt: string | null;
  cycleUsd: number;
  /** Chat tester spend this cycle, not counted anywhere else. */
  testerUsd: number;
  pastCycles: SpendCycle[];
  byKind: SpendByKind[];
  daily: SpendDay[];
};

export type OrgSpendRow = {
  organizationId: string;
  runningSince: string | null;
  currentWindowUsd: number;
  trackedUsd: number;
};

const num = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const str = (value: unknown): string | null =>
  typeof value === "string" ? value : null;

export function parseOrgSpendSummary(payload: unknown): OrgSpendSummary {
  const raw = (payload ?? {}) as Record<string, unknown>;
  const list = (value: unknown) =>
    Array.isArray(value) ? (value as Record<string, unknown>[]) : [];

  return {
    runningSince: str(raw.runningSince),
    lastPausedAt: str(raw.lastPausedAt),
    windowCount: num(raw.windowCount),
    currentWindowUsd: num(raw.currentWindowUsd),
    trackedUsd: num(raw.trackedUsd),
    untrackedUsd: num(raw.untrackedUsd),
    unpricedEvents: num(raw.unpricedEvents),
    estimatedEvents: num(raw.estimatedEvents),
    cycleMode: raw.cycleMode === "monthly" ? "monthly" : "manual",
    cycleDay: num(raw.cycleDay) || 1,
    cycleStartedAt: str(raw.cycleStartedAt),
    cycleUsd: num(raw.cycleUsd),
    testerUsd: num(raw.testerUsd),
    pastCycles: list(raw.pastCycles).map((row) => ({
      startedAt: String(row.startedAt),
      endedAt: String(row.endedAt),
      events: num(row.events),
      usd: num(row.usd),
    })),
    byKind: list(raw.byKind).map((row) => ({
      kind: String(row.kind) as AiUsageKind,
      events: num(row.events),
      inputTokens: num(row.inputTokens),
      outputTokens: num(row.outputTokens),
      usd: num(row.usd),
    })),
    daily: list(raw.daily).map((row) => ({
      day: String(row.day),
      events: num(row.events),
      usd: num(row.usd),
    })),
  };
}

/** Callers must check the user can see this organization first. */
export async function getOrgSpendSummary(
  orgId: string,
  days = 30
): Promise<OrgSpendSummary> {
  const { data, error } = await createAdminClient().rpc("org_ai_spend_summary", {
    p_organization_id: orgId,
    p_days: days,
  });
  if (error) throw new Error(error.message);
  return parseOrgSpendSummary(data);
}

/** Tracked spend for the given organizations, keyed by organization id. */
export async function getSpendByOrganization(
  orgIds: string[]
): Promise<Map<string, OrgSpendRow>> {
  const result = new Map<string, OrgSpendRow>();
  if (orgIds.length === 0) return result;

  const { data, error } = await createAdminClient().rpc("ai_spend_by_organization");
  if (error) {
    console.warn("[ai-usage] spend by organization failed", error.message);
    return result;
  }

  const wanted = new Set(orgIds);
  for (const row of data ?? []) {
    if (!wanted.has(row.organization_id)) continue;
    result.set(row.organization_id, {
      organizationId: row.organization_id,
      runningSince: row.running_since,
      currentWindowUsd: num(row.current_window_usd),
      trackedUsd: num(row.tracked_usd),
    });
  }
  return result;
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/** USD with up to four decimals, since single chats cost fractions of a cent. */
export function formatUsd(value: number): string {
  return usd.format(value);
}
