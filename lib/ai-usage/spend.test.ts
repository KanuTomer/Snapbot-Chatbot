import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { formatUsd, parseOrgSpendSummary } from "./spend";

describe("parseOrgSpendSummary", () => {
  it("converts the RPC payload, including numeric strings", () => {
    const summary = parseOrgSpendSummary({
      runningSince: "2026-10-27T10:00:00+00:00",
      lastPausedAt: null,
      windowCount: 2,
      currentWindowUsd: "0.0123",
      trackedUsd: 0.5,
      untrackedUsd: "0.02",
      unpricedEvents: 0,
      estimatedEvents: 1,
      byKind: [
        { kind: "chat", events: 3, inputTokens: 900, outputTokens: 120, usd: "0.0004" },
      ],
      daily: [{ day: "2026-10-27", events: 3, usd: 0.0004 }],
    });

    expect(summary.currentWindowUsd).toBeCloseTo(0.0123);
    expect(summary.untrackedUsd).toBeCloseTo(0.02);
    expect(summary.byKind[0]).toEqual({
      kind: "chat",
      events: 3,
      inputTokens: 900,
      outputTokens: 120,
      usd: 0.0004,
    });
    expect(summary.daily).toEqual([{ day: "2026-10-27", events: 3, usd: 0.0004 }]);
  });

  it("falls back to empty values for a missing payload", () => {
    expect(parseOrgSpendSummary(null)).toMatchObject({
      runningSince: null,
      windowCount: 0,
      trackedUsd: 0,
      byKind: [],
      daily: [],
    });
  });
});

describe("formatUsd", () => {
  it("keeps fractions of a cent visible", () => {
    expect(formatUsd(0.00042)).toBe("$0.0004");
    expect(formatUsd(12.5)).toBe("$12.50");
  });
});
