import { beforeEach, describe, expect, it, vi } from "vitest";

const LOADED = "2026-10-22T10:00:00.123+00:00";

const mocks = vi.hoisted(() => ({
  eqCalls: [] as unknown[][],
  savedRow: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/api/auth", () => ({
  getAuthenticatedUser: async () => ({ id: "user-1" }),
  getOrgAccess: async () => ({ role: "owner" }),
}));
vi.mock("@/lib/system/default-ai-model", () => ({ getDefaultChatModel: async () => "gemini-3.5-flash-lite" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => {
      let updating = false;
      const query: Record<string, unknown> = {
        select: () => query,
        update: () => {
          updating = true;
          return query;
        },
        eq: (...args: unknown[]) => {
          if (updating) mocks.eqCalls.push(args);
          return query;
        },
        // The existence check, then the update's result.
        maybeSingle: async () =>
          updating
            ? { data: mocks.savedRow, error: null }
            : { data: { organization_id: "org-1" }, error: null },
      };
      return query;
    },
  }),
}));

import { PATCH } from "./route";

function save(expectedUpdatedAt: string | null) {
  return PATCH(
    new Request("http://localhost/api", {
      method: "PATCH",
      body: JSON.stringify({
        title: "Acme Assistant",
        theme: "light",
        iconPreset: "chat_bubble",
        expectedUpdatedAt,
      }),
    }),
    { params: Promise.resolve({ orgId: "org-1" }) }
  );
}

beforeEach(() => {
  mocks.eqCalls.length = 0;
  mocks.savedRow = {
    title: "Acme Assistant",
    theme: "light",
    icon_preset: "chat_bubble",
    icon_url: null,
    chat_model: "gemini-3.5-flash-lite",
    welcome_message: null,
    launcher_hint: null,
    show_powered_by: true,
    powered_by_text: null,
    powered_by_url: null,
    custom_colors: null,
    approved_origins: [],
    open_animation: "reveal",
    created_at: LOADED,
    updated_at: "2026-10-22T10:05:00.456+00:00",
  };
});

describe("widget settings save", () => {
  it("updates only the version the page loaded", async () => {
    const response = await save(LOADED);

    expect(response.status).toBe(200);
    expect(mocks.eqCalls).toContainEqual(["updated_at", LOADED]);
    expect((await response.json()).settings.updatedAt).toBe("2026-10-22T10:05:00.456+00:00");
  });

  it("returns 409 instead of overwriting newer settings", async () => {
    mocks.savedRow = null;

    const response = await save(LOADED);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "changed_since_load" });
  });
});
