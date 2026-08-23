import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260815100000_defer_qualification_postprocess.sql"
  ),
  "utf8"
).replace(/\r\n/g, "\n");

function functionBody(name: string): string {
  const start = migration.indexOf(`create or replace function public.${name}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = migration.indexOf("\n$$;", start);
  expect(end).toBeGreaterThan(start);
  return migration.slice(start, end + 4);
}

describe("qualification post-processing deferral migration contract", () => {
  it("uses a separate bounded deferral counter without spending normal failure attempts", () => {
    const body = functionBody("defer_chat_postprocess(");
    expect(migration).toContain("postprocess_defer_attempts integer not null default 0");
    expect(body).toContain("v_max_deferrals constant integer := 48");
    expect(body).toContain("v_next_defer_attempts >= v_max_deferrals");
    expect(body).toContain("pgmq.archive('chat_postprocess', p_msg_id)");
    expect(body).toContain("'qualification_rate_limited', 'provider_rate_limited'");
    expect(body).not.toMatch(/set\s+postprocess_attempts\s*=/i);
    expect(migration).toContain(
      "revoke all on function public.defer_chat_postprocess(bigint, text, integer)"
    );
    expect(migration).toContain(
      "grant execute on function public.defer_chat_postprocess(bigint, text, integer)\n  to service_role"
    );
  });

  it("limits dead-letter recovery to explicit synthetic qualification rows", () => {
    const body = functionBody("requeue_synthetic_qualification_postprocess_dead_letters(");
    expect(body).toContain("p_request_ids uuid[]");
    expect(body).toContain("v_requested > 25");
    expect(body).toContain("o.slug like '%synthetic%'");
    expect(body).toContain("'{history,status}'");
    expect(body).toContain("'{cache,status}'");
    expect(body).toContain("'{retrieval,status}'");
    expect(body).toContain("'{qualification,status}'");
    expect(body).toContain("pg_catalog.jsonb_build_object('requestId', v_result.request_id)");
    expect(body).toContain("postprocess_attempts = 0");
    expect(body).toContain("postprocess_defer_attempts = 0");
    expect(migration).toContain(
      "revoke all on function public.requeue_synthetic_qualification_postprocess_dead_letters(uuid, uuid[])"
    );
    expect(migration).toContain(
      "grant execute on function public.requeue_synthetic_qualification_postprocess_dead_letters(uuid, uuid[])\n  to service_role"
    );
  });
});
