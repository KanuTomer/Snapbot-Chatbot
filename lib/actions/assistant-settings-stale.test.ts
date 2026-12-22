import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data: unknown; error: { code?: string; message: string } | null };

const mocks = vi.hoisted(() => ({
  calls: [] as { table: string; method: string; args: unknown[] }[],
  result: { data: null, error: null } as Result,
}));

/** Records every call on the settings tables; writes resolve to `mocks.result`. */
function settingsQuery(table: string) {
  const query: Record<string, unknown> = {};
  for (const method of ["update", "insert", "eq", "select"]) {
    query[method] = (...args: unknown[]) => {
      mocks.calls.push({ table, method, args });
      return query;
    };
  }
  query.maybeSingle = async () => mocks.result;
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => settingsQuery(table),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: settingsQuery }),
}));
vi.mock("@/lib/api/auth", () => ({
  requireStaffAdmin: async () => undefined,
  getOrgAccess: async () => ({ role: "owner" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updatePlatformAssistantSettingsAction } from "@/lib/actions/admin/assistant-settings";
import { updateOrgAssistantSettingsAction } from "@/lib/actions/assistant-settings";
import { STALE_SETTINGS_MESSAGE } from "@/lib/utils/stale-save";
import {
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  EMPTY_ORG_ASSISTANT_SETTINGS,
} from "@/lib/validations/assistant-settings";

const LOADED = "2026-10-22T10:00:00.123+00:00";
const SAVED = "2026-10-22T10:05:00.456+00:00";

function calls(method: string) {
  return mocks.calls.filter((call) => call.method === method);
}

beforeEach(() => {
  mocks.calls.length = 0;
  mocks.result = { data: { updated_at: SAVED }, error: null };
});

describe.each([
  {
    name: "org assistant settings",
    save: (version: string | null) =>
      updateOrgAssistantSettingsAction("org-1", EMPTY_ORG_ASSISTANT_SETTINGS, version),
  },
  {
    name: "sitewide assistant settings",
    save: (version: string | null) =>
      updatePlatformAssistantSettingsAction(DEFAULT_PLATFORM_ASSISTANT_SETTINGS, version),
  },
])("$name", ({ save }) => {
  it("saves only over the version the page loaded, and returns the new one", async () => {
    const result = await save(LOADED);

    expect(calls("eq")).toContainEqual(expect.objectContaining({ args: ["updated_at", LOADED] }));
    expect(result).toMatchObject({ success: true, data: { updatedAt: SAVED } });
  });

  it("refuses to overwrite a newer version", async () => {
    mocks.result = { data: null, error: null };

    expect(await save(LOADED)).toEqual({ success: false, error: STALE_SETTINGS_MESSAGE });
  });

  it("inserts when the page loaded no row, and refuses if one was created since", async () => {
    expect(await save(null)).toMatchObject({ success: true });
    expect(calls("insert")).toHaveLength(1);

    mocks.result = { data: null, error: { code: "23505", message: "duplicate key" } };
    expect(await save(null)).toEqual({ success: false, error: STALE_SETTINGS_MESSAGE });
  });
});
