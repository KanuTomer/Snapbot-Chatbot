import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260824081150_restore_legacy_plan_defaults.sql"
  ),
  "utf8"
).toLowerCase();

describe("legacy plan default migration", () => {
  it("restores only the free trial plan to managed Gemini", () => {
    expect(migration).toContain("where slug = 'free_trial'");
    expect(migration).toContain("allow_custom_api = false");
    expect(migration).toContain("allow_managed_api = true");
    expect(migration).not.toMatch(/update\s+public\.subscriptions/i);
    expect(migration).not.toMatch(/where\s+slug\s+in/i);
  });

  it("fails if the legacy plan configuration was not restored", () => {
    expect(migration).toContain("free_trial_legacy_configuration_failed");
  });
});
