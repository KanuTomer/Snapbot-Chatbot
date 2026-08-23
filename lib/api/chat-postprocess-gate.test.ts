import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const processQueuedChatPostprocess = vi.hoisted(() =>
  vi.fn(async () => ({ claimed: 0, completed: 0, deadLettered: 0 }))
);

const updateSession = vi.hoisted(() =>
  vi.fn(async () => new Response("session refreshed"))
);

vi.mock("@/lib/supabase/middleware", () => ({ updateSession }));
vi.mock("@/lib/chat/postprocess-worker", () => ({
  processQueuedChatPostprocess,
}));

import { POST } from "@/app/api/internal/chat-postprocess/route";
import { proxy } from "@/proxy";

const CRON_SECRET = "cron-secret-that-is-at-least-thirty-two-characters";

function workerRequest(authorization?: string, path = "/api/internal/chat-postprocess") {
  return new NextRequest(`https://candidate-preview.example${path}`, {
    method: "POST",
    headers: authorization ? { authorization } : undefined,
  });
}

describe("chat post-processing middleware gate", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it("lets the exact Cron bearer reach only the worker route", async () => {
    vi.stubEnv("CRON_SECRET", CRON_SECRET);

    const worker = await proxy(workerRequest(`Bearer ${CRON_SECRET}`));
    expect(worker.status).toBe(200);
    expect(worker.headers.get("x-middleware-next")).toBe("1");

    await proxy(workerRequest(`Bearer ${CRON_SECRET}`, "/api/organizations"));
    expect(updateSession).toHaveBeenCalledOnce();
  });

  it("does not grant the middleware bypass to invalid Cron credentials", async () => {
    vi.stubEnv("CRON_SECRET", CRON_SECRET);

    await proxy(workerRequest());
    await proxy(workerRequest("Bearer wrong"));

    vi.stubEnv("CRON_SECRET", "too-short");
    await proxy(workerRequest("Bearer too-short"));

    expect(updateSession).toHaveBeenCalledTimes(3);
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
