import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const processQueuedChatPostprocess = vi.hoisted(() =>
  vi.fn(async () => ({ claimed: 0, completed: 0, deadLettered: 0 }))
);

vi.mock("@/lib/supabase/middleware", () => ({
  updateSession: vi.fn(() => {
    throw new Error("Supabase Auth middleware should not run for this test");
  }),
}));
vi.mock("@/lib/chat/postprocess-worker", () => ({
  processQueuedChatPostprocess,
}));

import { POST } from "@/app/api/internal/chat-postprocess/route";
import { proxy } from "@/proxy";

const CRON_SECRET = "cron-secret-that-is-at-least-thirty-two-characters";
const BENCHMARK_SECRET = "benchmark-secret-that-is-long-enough";

function workerRequest(authorization?: string, path = "/api/internal/chat-postprocess") {
  return new NextRequest(`https://candidate-preview.example${path}`, {
    method: "POST",
    headers: authorization ? { authorization } : undefined,
  });
}

describe("chat post-processing preview gate", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lets the exact Cron bearer reach only the worker route", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("BENCHMARK_ACCESS_TOKEN", BENCHMARK_SECRET);
    vi.stubEnv("CRON_SECRET", CRON_SECRET);

    const worker = await proxy(workerRequest(`Bearer ${CRON_SECRET}`));
    expect(worker.status).toBe(200);
    expect(worker.headers.get("x-middleware-next")).toBe("1");

    const otherPath = await proxy(
      workerRequest(`Bearer ${CRON_SECRET}`, "/api/organizations")
    );
    expect(otherPath.status).toBe(401);
  });

  it("rejects a missing, wrong, or weak Cron credential", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("BENCHMARK_ACCESS_TOKEN", BENCHMARK_SECRET);
    vi.stubEnv("CRON_SECRET", CRON_SECRET);

    expect((await proxy(workerRequest())).status).toBe(401);
    expect((await proxy(workerRequest("Bearer wrong"))).status).toBe(401);

    vi.stubEnv("CRON_SECRET", "too-short");
    expect((await proxy(workerRequest("Bearer too-short"))).status).toBe(401);
  });

  it("revalidates the strong bearer at the worker route", async () => {
    vi.stubEnv("CRON_SECRET", CRON_SECRET);

    const accepted = await POST(workerRequest(`Bearer ${CRON_SECRET}`));
    expect(accepted.status).toBe(200);
    expect(processQueuedChatPostprocess).toHaveBeenCalledWith(10);

    expect((await POST(workerRequest("Bearer wrong"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "too-short");
    expect((await POST(workerRequest("Bearer too-short"))).status).toBe(401);
  });
});
