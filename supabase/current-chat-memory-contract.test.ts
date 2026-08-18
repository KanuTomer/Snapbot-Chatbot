import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260818110000_add_current_chat_memory.sql"),
  "utf8"
);
const forwardFix = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260818111500_fix_dashboard_memory_reservation_surface.sql"),
  "utf8"
);
const settlementFix = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260818113000_fix_memory_settlement_reservation_surface.sql"
  ),
  "utf8"
);

describe("current chat memory migration contract", () => {
  it("keeps memory service-role-only and scoped to a widget or dashboard session", () => {
    expect(migration).toContain("create table if not exists public.chat_session_memory");
    expect(migration).toContain("chat_session_memory_owner_valid");
    expect(migration).toContain("revoke all on public.chat_session_memory from public, anon, authenticated");
    expect(migration).toContain("interval '2 hours'");
    expect(migration).toContain("snapbot-chat-memory-expiry-daily");
  });

  it("extends the one-RPC preparation and atomic settlement contracts", () => {
    expect(migration).toContain("private.load_widget_conversation_memory");
    expect(migration).toContain("private.load_dashboard_conversation_memory");
    expect(migration).toContain("p_dashboard_session_id uuid");
    expect(migration).toContain("p_memory jsonb");
    expect(migration).toContain("private.append_chat_session_memory");
    expect(forwardFix).toContain("and surface = 'dashboard'");
    expect(settlementFix).toContain("v_reservation.surface = 'widget'");
    expect(settlementFix).toContain("v_reservation.surface = 'dashboard'");
    expect(settlementFix).not.toContain("v_reservation.source");
  });
});
