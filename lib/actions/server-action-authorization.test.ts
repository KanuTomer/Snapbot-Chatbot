import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  access: null as { role: string } | null,
  adminFrom: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
  }),
}));

// Org access comes from the staff list: staff admins act as "owner",
// developers as "admin", everyone else has none.
vi.mock("@/lib/api/auth", () => ({
  getOrgAccess: async () => mocks.access,
}));

// The service-role client: any query on it is recorded.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: mocks.adminFrom }),
}));
vi.mock("@/lib/notifications/telegram", () => ({ getTelegramBotUsername: () => "snapbot_bot" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { getTelegramIntegrationStatus } from "@/lib/actions/telegram";

function adminRows(rowsByTable: Record<string, unknown>) {
  mocks.adminFrom.mockImplementation((table: string) => {
    const rows = rowsByTable[table];
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: rows, error: null }),
    };
    return query;
  });
}

const callers = {
  anonymous: { user: null, access: null },
  "non-staff": { user: { id: "user-x" }, access: null },
  developer: { user: { id: "user-d" }, access: { role: "admin" } },
  "staff admin": { user: { id: "user-a" }, access: { role: "owner" } },
};

function callAs(caller: keyof typeof callers) {
  mocks.user = callers[caller].user;
  mocks.access = callers[caller].access;
}

beforeEach(() => {
  vi.clearAllMocks();
  adminRows({
    telegram_integrations: {
      is_active: false,
      notify_threshold: "hot",
      connect_token: "secret-token",
      connect_token_expires_at: new Date(Date.now() + 600_000).toISOString(),
    },
  });
});

describe("getTelegramIntegrationStatus", () => {
  it.each(["anonymous", "non-staff"] as const)(
    "gives %s callers no connect link or token",
    async (caller) => {
      callAs(caller);
      const status = await getTelegramIntegrationStatus("org-1");
      expect(status.pendingConnectUrl).toBeNull();
      expect(JSON.stringify(status)).not.toContain("secret-token");
      expect(mocks.adminFrom).not.toHaveBeenCalled();
    }
  );

  it.each(["developer", "staff admin"] as const)(
    "gives %s callers the pending connect link",
    async (caller) => {
      callAs(caller);
      const status = await getTelegramIntegrationStatus("org-1");
      expect(status.pendingConnectUrl).toBe("https://t.me/snapbot_bot?start=secret-token");
    }
  );
});
