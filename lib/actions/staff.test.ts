import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  staffRole: null as string | null,
  insert: vi.fn(),
  update: vi.fn(),
  invite: vi.fn(),
  updateUserById: vi.fn(),
  existingUserId: null as string | null,
  staffRows: [] as { email: string; display_name: string | null }[],
  accountIds: {} as Record<string, string>,
  profiles: [] as { id: string; full_name: string | null }[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
    rpc: async () => ({ data: mocks.staffRole, error: null }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "profiles") {
        return { select: () => ({ in: async () => ({ data: mocks.profiles }) }) };
      }
      expect(table).toBe("staff");
      const updated = {
        eq: () => updated,
        select: () => updated,
        maybeSingle: async () => ({ data: { email: "dev@example.com" }, error: null }),
      };
      return {
        insert: mocks.insert,
        update: (values: unknown) => {
          mocks.update(values);
          return updated;
        },
        delete: () => ({ eq: async () => ({ error: null }) }),
        select: () => ({
          order: async () => ({
            data: mocks.staffRows.map((row) => ({
              role: "developer",
              created_at: "2026-10-30T00:00:00Z",
              disabled_at: null,
              invited_by: null,
              disabled_by: null,
              ...row,
            })),
            error: null,
          }),
        }),
      };
    },
    rpc: async (_name: string, args: { p_email: string }) => ({
      data: mocks.accountIds[args.p_email] ?? mocks.existingUserId,
      error: null,
    }),
    auth: {
      admin: {
        inviteUserByEmail: mocks.invite,
        updateUserById: mocks.updateUserById,
      },
    },
  }),
}));

vi.mock("@/lib/billing/usage", () => ({ createTrialSubscription: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/notifications/admin-alerts", () => ({ notifyAdmins: vi.fn() }));

import { notifyAdmins } from "@/lib/notifications/admin-alerts";

import { inviteStaffAction, listStaffAction, setStaffDisabledAction } from "./staff";

function inviteForm(email = "New.Dev@Example.com ", role = "developer") {
  const form = new FormData();
  form.set("email", email);
  form.set("role", role);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { id: "admin-1", email: "boss@example.com" };
  mocks.staffRole = "admin";
  mocks.existingUserId = null;
  mocks.insert.mockResolvedValue({ error: null });
  mocks.invite.mockResolvedValue({ data: { user: { id: "new-user" } }, error: null });
  mocks.updateUserById.mockResolvedValue({ error: null });
});

describe("inviteStaffAction", () => {
  it.each([
    ["signed out", null, null],
    ["not staff", { id: "u", email: "x@example.com" }, null],
    ["a developer", { id: "u", email: "x@example.com" }, "developer"],
  ])("refuses when the caller is %s", async (_label, user, role) => {
    mocks.user = user;
    mocks.staffRole = role;

    const result = await inviteStaffAction(inviteForm());

    expect(result.success).toBe(false);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.invite).not.toHaveBeenCalled();
  });

  it("adds the staff row and sends an invitation", async () => {
    const result = await inviteStaffAction(inviteForm());

    expect(result).toEqual({ success: true, data: { invited: true } });
    expect(mocks.insert).toHaveBeenCalledWith({
      email: "new.dev@example.com",
      role: "developer",
      display_name: null,
      invited_by: "admin-1",
    });
    expect(mocks.invite).toHaveBeenCalledWith(
      "new.dev@example.com",
      expect.objectContaining({ redirectTo: expect.stringMatching(/\/auth\/confirm$/) })
    );
  });

  it("gives an existing account access without a new invitation", async () => {
    mocks.existingUserId = "existing-user";

    const result = await inviteStaffAction(inviteForm());

    expect(result).toEqual({ success: true, data: { invited: false } });
    expect(mocks.invite).not.toHaveBeenCalled();
  });
});

describe("setStaffDisabledAction", () => {
  it("is admin-only", async () => {
    mocks.staffRole = "developer";

    const result = await setStaffDisabledAction("dev@example.com", true);

    expect(result.success).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses to disable the caller's own access", async () => {
    const result = await setStaffDisabledAction("Boss@Example.com", true);

    expect(result.success).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("records who disabled someone and ends their sessions", async () => {
    mocks.existingUserId = "dev-user";

    const result = await setStaffDisabledAction("dev@example.com", true);

    expect(result.success).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ disabled_by: "admin-1", disabled_at: expect.any(String) })
    );
    expect(mocks.updateUserById).toHaveBeenCalledWith("dev-user", { ban_duration: "876000h" });
    expect(notifyAdmins).toHaveBeenCalledWith(
      expect.objectContaining({ title: "dev@example.com disabled", actor: "boss@example.com" })
    );
  });

  it("emails nobody when the change is refused", async () => {
    mocks.staffRole = "developer";

    await setStaffDisabledAction("dev@example.com", true);

    expect(notifyAdmins).not.toHaveBeenCalled();
  });
});

describe("listStaffAction", () => {
  it("prefers the team name, then the profile name, then nothing", async () => {
    mocks.user = { id: "admin-1", email: "admin@example.com" };
    mocks.staffRole = "admin";
    mocks.staffRows = [
      { email: "named@example.com", display_name: "Team Name" },
      { email: "profile@example.com", display_name: null },
      { email: "blank@example.com", display_name: null },
      { email: "invited@example.com", display_name: null },
    ];
    mocks.accountIds = { "profile@example.com": "u-profile", "blank@example.com": "u-blank" };
    mocks.profiles = [
      { id: "u-profile", full_name: "Profile Name" },
      { id: "u-blank", full_name: "" },
    ];

    const result = await listStaffAction();

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.map((member) => member.name)).toEqual([
      "Team Name",
      "Profile Name",
      null,
      null,
    ]);
  });
});
