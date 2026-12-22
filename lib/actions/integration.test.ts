import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  role: "owner" as string | null,
  existing: null as { organization_id: string } | null,
  write: vi.fn(),
}));

vi.mock("@/lib/api/auth", () => ({
  getOrgAccess: async () => (mocks.role ? { role: mocks.role } : null),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: mocks.existing, error: null }),
        update: (values: unknown) => {
          mocks.write("update", values);
          return { eq: async () => ({ error: null }) };
        },
        insert: async (values: unknown) => {
          mocks.write("insert", values);
          return { error: null };
        },
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateApprovedOriginsAction } from "./integration";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.role = "owner";
  mocks.existing = null;
});

describe("updateApprovedOriginsAction", () => {
  it.each([null])("refuses a caller without staff access (%s)", async (role) => {
    mocks.role = role;

    const result = await updateApprovedOriginsAction("org-1", ["https://client.com"]);

    expect(result.success).toBe(false);
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("rejects an address with a path or plain http", async () => {
    for (const origin of ["https://client.com/shop", "http://client.com"]) {
      const result = await updateApprovedOriginsAction("org-1", [origin]);
      expect(result.success).toBe(false);
    }
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("normalizes, de-duplicates and saves the list", async () => {
    const result = await updateApprovedOriginsAction("org-1", [
      " HTTPS://Client.com ",
      "https://client.com",
      "http://localhost:3000",
    ]);

    expect(result).toEqual({
      success: true,
      data: { approvedOrigins: ["https://client.com", "http://localhost:3000"] },
    });
    expect(mocks.write).toHaveBeenCalledWith(
      "insert",
      expect.objectContaining({
        organization_id: "org-1",
        approved_origins: ["https://client.com", "http://localhost:3000"],
      })
    );
  });

  it("updates an existing settings row", async () => {
    mocks.existing = { organization_id: "org-1" };

    await updateApprovedOriginsAction("org-1", ["https://client.com"]);

    expect(mocks.write).toHaveBeenCalledWith(
      "update",
      expect.objectContaining({ approved_origins: ["https://client.com"] })
    );
  });
});
