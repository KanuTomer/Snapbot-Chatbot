import { describe, expect, it } from "vitest";

import {
  planAllowsApiAccess,
  planAllowsWhiteLabel,
} from "@/lib/billing/plan-features";
import type { Plan } from "@/types";

function plan(partial: Partial<Plan>): Plan {
  return partial as Plan;
}

describe("planAllowsApiAccess", () => {
  it("returns true when allow_api_access is true", () => {
    expect(planAllowsApiAccess(plan({ allow_api_access: true }))).toBe(true);
  });

  it("returns false when allow_api_access is false", () => {
    expect(planAllowsApiAccess(plan({ allow_api_access: false }))).toBe(false);
  });
});

describe("planAllowsWhiteLabel", () => {
  it("returns true when allow_white_label is true", () => {
    expect(planAllowsWhiteLabel(plan({ allow_white_label: true }))).toBe(true);
  });
});
