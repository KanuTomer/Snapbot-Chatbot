import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  staffRole: "developer" as string | null,
  org: { id: "org-1" } as { id: string } | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
  }),
}));
vi.mock("@/lib/auth/staff", () => ({ getStaffRole: async () => mocks.staffRole }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: mocks.org, error: null }),
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: [{ id: "org-1" }, { id: "org-2" }], error: null }),
    };
    return { from: () => query };
  },
}));

import { getOrgAccess, listAccessibleOrgIds } from "./auth";

beforeEach(() => {
  mocks.user = { id: "user-1" };
  mocks.staffRole = "developer";
  mocks.org = { id: "org-1" };
});

describe("getOrgAccess", () => {
  it("gives staff developers admin access to any organization", async () => {
    expect(await getOrgAccess("org-1")).toEqual({ role: "admin" });
  });

  it("gives staff admins owner access (delete, rotate Site ID, analytics)", async () => {
    mocks.staffRole = "admin";
    expect(await getOrgAccess("org-1")).toEqual({ role: "owner" });
  });

  it("refuses non-staff and signed-out callers", async () => {
    mocks.staffRole = null;
    expect(await getOrgAccess("org-1")).toBeNull();

    mocks.staffRole = "admin";
    mocks.user = null;
    expect(await getOrgAccess("org-1")).toBeNull();
  });

  it("refuses an organization that does not exist", async () => {
    mocks.org = null;
    expect(await getOrgAccess("missing")).toBeNull();
  });
});

describe("listAccessibleOrgIds", () => {
  it("lists every organization for staff and none for anyone else", async () => {
    expect(await listAccessibleOrgIds()).toEqual(["org-1", "org-2"]);

    mocks.staffRole = null;
    expect(await listAccessibleOrgIds()).toEqual([]);
  });
});
