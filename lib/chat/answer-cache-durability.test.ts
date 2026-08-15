import { beforeEach, describe, expect, it, vi } from "vitest";

const upsert = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: vi.fn(() => ({ upsert })),
  }),
}));

import { setCachedAnswer } from "@/lib/chat/answer-cache";

describe("durable answer-cache writes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a database write failure so the queue can retry", async () => {
    upsert.mockResolvedValue({ error: { message: "database unavailable" } });

    await expect(
      setCachedAnswer({
        orgId: "org-1",
        question: "What is the price?",
        answer: "Synthetic answer",
        citations: [],
        scope: { language: "en", knowledgeRevision: 3 },
      }),
    ).rejects.toThrow("Answer cache write failed: database unavailable");
  });
});
