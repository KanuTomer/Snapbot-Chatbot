import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260813153500_protect_cron_and_bound_recovery.sql",
  ),
  "utf8",
);
const optionalBypassMigration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260823172843_make_vercel_cron_bypass_optional.sql",
  ),
  "utf8",
);
const manager = readFileSync(
  resolve(process.cwd(), "scripts/manage-chat-postprocess-cron.mjs"),
  "utf8",
);
const environmentTemplate = readFileSync(
  resolve(process.cwd(), "scripts/chat-postprocess-cron.env.example"),
  "utf8",
);

describe("chat post-processing Cron migration", () => {
  it("stores only a private dispatcher call in the Cron command", () => {
    const scheduleCall = migration.match(
      /select cron\.schedule\([\s\S]*?\) into v_job_id;/,
    )?.[0];

    expect(scheduleCall).toBeDefined();
    expect(scheduleCall).toContain(
      "'select private.dispatch_chat_postprocess_worker();'",
    );
    expect(scheduleCall).not.toMatch(/https:\/\//i);
    expect(scheduleCall).not.toMatch(/bearer/i);
    expect(scheduleCall).not.toMatch(
      /p_worker_(?:base_url|token)|p_vercel_protection_bypass/i,
    );
    expect(migration).toContain(
      "perform cron.alter_job(v_job_id, active := true);",
    );
  });

  it("keeps runtime operations service-role-only", () => {
    for (const signature of [
      "public.configure_chat_postprocess_cron(text, text, text)",
      "public.disable_chat_postprocess_cron(boolean)",
      "public.get_chat_postprocess_cron_status()",
    ]) {
      const escaped = signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      expect(migration).toMatch(
        new RegExp(
          `revoke all on function ${escaped}\\s+from public, anon, authenticated;`,
        ),
      );
      expect(migration).toMatch(
        new RegExp(
          `grant execute on function ${escaped}\\s+to service_role;`,
        ),
      );
    }

    expect(migration).toMatch(
      /revoke all on function private\.dispatch_chat_postprocess_worker\(\)[\s\S]*?service_role;/,
    );
    expect(migration).toMatch(
      /revoke all on function private\.refund_expired_chat_reservations_global\(integer\)[\s\S]*?service_role;/,
    );
  });

  it("uses required worker credentials and an optional Vercel bypass", () => {
    expect(optionalBypassMigration).toContain("[.]vercel[.]app$");
    expect(optionalBypassMigration).toContain("snapbot_chat_postprocess_worker_url");
    expect(optionalBypassMigration).toContain("snapbot_chat_postprocess_worker_token");
    expect(optionalBypassMigration).toContain(
      "p_vercel_protection_bypass text default null",
    );
    expect(optionalBypassMigration).toContain(
      "if v_vercel_bypass is not null then",
    );
    expect(optionalBypassMigration).toContain(
      "'x-vercel-protection-bypass', v_vercel_bypass",
    );
    expect(optionalBypassMigration).toContain(
      "'Authorization', 'Bearer ' || v_worker_token",
    );
    expect(optionalBypassMigration).toContain(
      "'requiredSecretsStoredInVault', 2",
    );
    expect(optionalBypassMigration).not.toMatch(
      /'workerToken'|'decryptedSecret'/i,
    );
    expect(manager).toContain("p_vercel_protection_bypass");
    expect(manager).toContain('optional("CHAT_POSTPROCESS_VERCEL_BYPASS")');
    expect(environmentTemplate).toContain(
      "CHAT_POSTPROCESS_VERCEL_BYPASS=",
    );
  });

  it("refunds expired reservations in a lock-safe bounded batch", () => {
    expect(migration).toContain(
      "private.refund_expired_chat_reservations_global(100)",
    );
    expect(migration).toMatch(/limit v_batch_size\s+for update of s skip locked/i);
    expect(migration).toMatch(/limit v_remaining\s+for update of r skip locked/i);
    expect(migration).toContain("set status = 'expired'");
    expect(migration).toContain(
      "set credits_remaining = s.credits_remaining + v_refund",
    );
    expect(migration).toContain("'expiredBacklog', v_expired_reservation_backlog");
  });

  it("archives post-processing after twelve failures and reports aggregates only", () => {
    expect(migration).toContain("postprocess_dead_lettered_at timestamptz");
    expect(migration).toContain("if v_next_attempts >= 12 then");
    expect(migration).toContain("pgmq.archive('chat_postprocess', p_msg_id)");
    expect(migration).toContain("'maxAttempts', 12");
    expect(migration).toContain("'deadLetters', pg_catalog.jsonb_build_object(");
    expect(migration).not.toContain("'postprocessDeadLetterReason'");
  });
});
