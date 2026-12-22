import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: { id: "user-o" } as { id: string } | null,
  role: "owner" as string | null,
  adminFrom: vi.fn(),
  deleteResult: { data: [{ id: "org-1" }], error: null } as {
    data: { id: string }[] | null;
    error: { message: string } | null;
  },
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
  }),
}));
// Staff admins act as the org "owner"; developers as "admin".
vi.mock("@/lib/api/auth", () => ({
  getOrgAccess: async () => (mocks.role ? { role: mocks.role } : null),
}));
vi.mock("@/lib/auth/staff", () => ({ getStaffRole: async () => null }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: mocks.adminFrom }),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { deleteOrganizationAction } from "@/lib/actions/organization";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { id: "user-o" };
  mocks.role = "owner";
  mocks.deleteResult = { data: [{ id: "org-1" }], error: null };
  mocks.adminFrom.mockImplementation(() => {
    const query = {
      delete: () => query,
      eq: () => query,
      select: async () => mocks.deleteResult,
    };
    return query;
  });
});

describe("deleteOrganizationAction", () => {
  it.each(["admin", null])("refuses a %s caller without touching data", async (role) => {
    mocks.role = role;
    const result = await deleteOrganizationAction("org-1");
    expect(result.success).toBe(false);
    expect(mocks.adminFrom).not.toHaveBeenCalled();
  });

  it("deletes the organization in a single statement", async () => {
    const result = await deleteOrganizationAction("org-1");
    expect(result.success).toBe(true);
    expect(mocks.adminFrom).toHaveBeenCalledTimes(1);
    expect(mocks.adminFrom).toHaveBeenCalledWith("organizations");
    expect(mocks.revalidatePath).toHaveBeenCalled();
  });

  it("reports a failed delete instead of success", async () => {
    mocks.deleteResult = { data: null, error: { message: "constraint violation" } };
    const result = await deleteOrganizationAction("org-1");
    expect(result.success).toBe(false);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("reports an organization that no longer exists", async () => {
    mocks.deleteResult = { data: [], error: null };
    const result = await deleteOrganizationAction("org-1");
    expect(result).toEqual({ success: false, error: "Organization not found" });
  });
});
