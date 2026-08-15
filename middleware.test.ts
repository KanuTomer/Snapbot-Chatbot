import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const updateSession = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/middleware", () => ({ updateSession }));

import { proxy } from "@/proxy";

describe("middleware public widget bypass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VERCEL_ENV", "production");
    updateSession.mockResolvedValue(new Response("session refreshed"));
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "/widget.js",
    "/api/widget/config",
    "/api/widget/session",
    "/api/widget/visit",
    "/api/widget/chat",
    "/api/widget/chat/stream",
  ])("skips Supabase Auth middleware for %s", async (pathname) => {
    const response = await proxy(
      new NextRequest(`https://preview.example${pathname}`)
    );

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("still refreshes authentication for dashboard requests", async () => {
    const request = new NextRequest("https://preview.example/dashboard");

    await proxy(request);

    expect(updateSession).toHaveBeenCalledOnce();
    expect(updateSession).toHaveBeenCalledWith(request);
  });
});
