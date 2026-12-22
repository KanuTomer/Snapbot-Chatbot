import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  validateProviderKey: vi.fn(),
  syncDefaultModel: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/notifications/admin-alerts", () => ({ notifyAdmins: vi.fn() }));
vi.mock("@/lib/api/auth", () => ({ requireStaffAdmin: vi.fn() }));
vi.mock("@/lib/crypto/encrypt", () => ({ encrypt: (value: string) => `enc:${value}` }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: mocks.from }),
}));
vi.mock("@/lib/providers/validate-key", () => ({
  validateProviderKey: mocks.validateProviderKey,
  providerValidationErrorCode: () => "invalid_credentials",
}));

vi.mock("@/lib/providers/resolver", () => ({ resolveApiKey: vi.fn() }));
vi.mock("@/lib/providers/sync-default-model", () => ({
  syncDefaultModel: mocks.syncDefaultModel,
}));

import { updateProviderKeyAction } from "./platform";

describe("updateProviderKeyAction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mocks.from.mockReset();
    mocks.validateProviderKey.mockReset();
    mocks.syncDefaultModel.mockReset();
  });

  it("leaves the stored key untouched when the new key fails validation", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.validateProviderKey.mockRejectedValue(new Error("401 bad key"));

    const result = await updateProviderKeyAction("gemini", "typo-key");

    expect(result.success).toBe(false);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("stores a key that validates", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ upsert });
    mocks.validateProviderKey.mockResolvedValue(undefined);

    const result = await updateProviderKeyAction("gemini", " good-key ");

    expect(result.success).toBe(true);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ encrypted_key: "enc:good-key", active: true }),
      { onConflict: "provider" }
    );
  });

  it("points the default model at the new AI provider, but not for Firecrawl", async () => {
    mocks.from.mockReturnValue({ upsert: vi.fn().mockResolvedValue({ error: null }) });

    await updateProviderKeyAction("openai", " sk-good ");
    expect(mocks.syncDefaultModel).toHaveBeenCalledWith("sk-good");

    mocks.syncDefaultModel.mockClear();
    await updateProviderKeyAction("firecrawl", "fc-good");
    expect(mocks.syncDefaultModel).not.toHaveBeenCalled();
  });
});
