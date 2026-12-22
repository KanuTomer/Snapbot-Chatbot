import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  callAdminRpc: vi.fn(),
  decrypt: vi.fn(),
  preparePayload: {} as Record<string, unknown>,
}));

vi.mock("@/lib/supabase/admin-rpc", () => ({ callAdminRpc: mocks.callAdminRpc }));
vi.mock("@/lib/crypto/encrypt", () => ({ decrypt: mocks.decrypt }));
vi.mock("@/lib/chat/postprocess-worker", () => ({ processQueuedChatPostprocess: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));

import { ChatPreparationError, prepareDashboardChat } from "@/lib/chat/runtime-context";

const REQUEST_ID = "11111111-1111-4111-8111-111111111111";

function reservedPayload(overrides: Record<string, unknown> = {}) {
  return {
    authorized: true,
    allowed: true,
    requestId: REQUEST_ID,
    reservationStatus: "created",
    billingUserId: "billing-user",
    period: "2026-10",
    chatModel: "gemini-3.5-flash-lite",
    encryptedGeminiKey: "encrypted",
    ...overrides,
  };
}

function prepare() {
  return prepareDashboardChat({
    requestId: REQUEST_ID,
    orgId: "org-1",
    authenticatedUserId: "user-1",
  });
}

function releaseCalls() {
  return mocks.callAdminRpc.mock.calls.filter(([name]) => name === "release_chat_request");
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.decrypt.mockReturnValue("gemini-key");
  mocks.callAdminRpc.mockImplementation(async (name: string) =>
    name === "prepare_dashboard_chat"
      ? { data: mocks.preparePayload, error: null }
      : { data: { released: true }, error: null }
  );
});

describe("reservation release when the runtime can't be built", () => {
  it("releases a new reservation when the key won't decrypt", async () => {
    mocks.preparePayload = reservedPayload();
    mocks.decrypt.mockImplementation(() => {
      throw new Error("bad key");
    });

    await expect(prepare()).rejects.toThrow("bad key");
    expect(releaseCalls()).toEqual([
      ["release_chat_request", { p_request_id: REQUEST_ID, p_reason: "runtime_preparation_failed" }],
    ]);
  });

  it("releases a new reservation when no key is configured", async () => {
    mocks.preparePayload = reservedPayload({ encryptedGeminiKey: null });

    await expect(prepare()).rejects.toThrow();
    expect(releaseCalls()).toHaveLength(1);
  });

  it("still reports the original error when the release itself fails", async () => {
    mocks.preparePayload = reservedPayload({ encryptedGeminiKey: null });
    mocks.callAdminRpc.mockImplementation(async (name: string) =>
      name === "prepare_dashboard_chat"
        ? { data: mocks.preparePayload, error: null }
        : { data: null, error: { message: "connection reset" } }
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(prepare()).rejects.toThrow("A validated AI provider API key is not configured");
    consoleError.mockRestore();
  });

  it("leaves an existing reservation from an earlier attempt alone", async () => {
    mocks.preparePayload = reservedPayload({ reservationStatus: "existing", encryptedGeminiKey: null });

    await expect(prepare()).rejects.toThrow();
    expect(releaseCalls()).toHaveLength(0);
  });

  it("releases nothing when the request was denied before reserving", async () => {
    mocks.preparePayload = { authorized: true, allowed: false, reason: "credits_exhausted" };

    await expect(prepare()).rejects.toBeInstanceOf(ChatPreparationError);
    expect(releaseCalls()).toHaveLength(0);
  });

  it("releases nothing when the runtime builds", async () => {
    mocks.preparePayload = reservedPayload();

    await expect(prepare()).resolves.toMatchObject({ geminiApiKey: "gemini-key" });
    expect(releaseCalls()).toHaveLength(0);
  });
});
