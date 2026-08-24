import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260824072446_default_new_users_to_byok.sql"
  ),
  "utf8"
).toLowerCase();

describe("BYOK default migration", () => {
  it("makes only the free trial plan Gemini BYOK", () => {
    expect(migration).toContain("where slug = 'free_trial'");
    expect(migration).toContain("allow_custom_api = true");
    expect(migration).toContain("allow_managed_api = false");
    expect(migration).not.toMatch(/update\s+public\.subscriptions/i);
    expect(migration).not.toMatch(/where\s+slug\s+in/i);
  });

  it("fails the migration if the expected plan was not configured", () => {
    expect(migration).toContain("free_trial_byok_configuration_failed");
  });
});
