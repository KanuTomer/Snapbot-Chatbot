import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migrationsDir = resolve(process.cwd(), "supabase/migrations");

describe("migration SQL keywords", () => {
  it("never schema-qualifies GREATEST or LEAST, which are keywords, not functions", () => {
    const offenders = readdirSync(migrationsDir)
      .filter((name) => name.endsWith(".sql"))
      .filter((name) => !name.startsWith("20261021090000_"))
      .filter((name) =>
        /pg_catalog\.(?:greatest|least)\s*\(/i.test(
          readFileSync(resolve(migrationsDir, name), "utf8")
        )
      );
    expect(offenders).toEqual([]);
  });

  it("redefines adjust_credits with an unqualified GREATEST", () => {
    const fix = readFileSync(
      resolve(migrationsDir, "20261021120000_fix_adjust_credits_greatest.sql"),
      "utf8"
    ).toLowerCase();
    expect(fix).toContain("create or replace function public.adjust_credits(");
    expect(fix).toContain("greatest(0::numeric, credits_remaining + p_delta)");
    expect(fix).toContain("to service_role;");
  });
});
