import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260813145136_minimize_queue_and_atomically_invalidate_knowledge.sql",
  ),
  "utf8",
);
const indexContent = readFileSync(
  resolve(process.cwd(), "lib/rag/index-content.ts"),
  "utf8",
);

const rpc = vi.hoisted(() => vi.fn());
const from = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from, rpc }),
}));

import { invalidateAnswerCacheForOrg } from "@/lib/chat/answer-cache";

describe("durable knowledge invalidation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uses one atomic RPC and propagates a failed invalidation", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "database unavailable" },
    });

    await expect(invalidateAnswerCacheForOrg("org-1")).rejects.toThrow(
      "Knowledge cache invalidation failed: database unavailable",
    );
    expect(rpc).toHaveBeenCalledWith("bump_knowledge_revision", {
      p_organization_id: "org-1",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("invalidates revision and cached rows inside the same database helper", () => {
    expect(migration).toMatch(
      /create or replace function private\.invalidate_organization_knowledge\([\s\S]*?update public\.organizations[\s\S]*?delete from public\.chat_answer_cache[\s\S]*?\$\$;/,
    );
    expect(migration).toContain(
      "v_revision := private.invalidate_organization_knowledge(p_organization_id);",
    );
    expect(migration).toContain(
      "grant execute on function public.bump_knowledge_revision(uuid) to service_role;",
    );
  });

  it("covers every document chunk mutation with statement-level triggers", () => {
    for (const operation of ["insert", "delete", "update"]) {
      expect(migration).toContain(
        `create trigger document_chunks_invalidate_knowledge_${operation}`,
      );
    }
    expect(migration).toContain("referencing new table as new_chunks");
    expect(migration).toContain("referencing old table as old_chunks");
    expect(migration).toMatch(
      /revoke all on function private\.invalidate_knowledge_after_chunk_insert\(\)[\s\S]*?public, anon, authenticated, service_role;/,
    );
  });

  it("removes stale chunks for empty reindexes and never ignores delete failures", () => {
    const indexPageRecord = indexContent.match(
      /async function indexPageRecord\([\s\S]*?^}/m,
    )?.[0];

    expect(indexPageRecord).toBeDefined();
    expect(indexPageRecord).toContain("const { error: deleteError }");
    expect(indexPageRecord).toContain("if (deleteError)");
    expect(indexPageRecord?.indexOf("if (chunks.length === 0) return 0;")).toBeGreaterThan(
      indexPageRecord?.indexOf('.from("document_chunks")') ?? Number.MAX_SAFE_INTEGER,
    );
    expect(indexContent).not.toContain("invalidateAnswerCacheForOrg");
  });
});

describe("minimal post-processing queue contract", () => {
  it("rewrites committed queue payloads to requestId only", () => {
    const minimizer = migration.match(
      /create or replace function private\.minimize_chat_postprocess_queue_messages\(\)[\s\S]*?\$\$;/,
    )?.[0];

    expect(minimizer).toBeDefined();
    expect(minimizer).toContain("'requestId', n.request_id");
    expect(minimizer).not.toContain("organizationId");
    expect(migration).toContain(
      "create trigger chat_request_results_minimize_queue_message",
    );
  });
});
