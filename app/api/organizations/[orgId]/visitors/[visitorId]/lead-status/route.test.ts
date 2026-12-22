import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  inserts: [] as { table: string; row: Record<string, unknown> }[],
  updates: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/api/auth", () => ({
  getAuthenticatedUser: async () => ({ id: "user-1" }),
  getOrgAccess: async () => ({ role: "member" }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({
          data: { id: "profile-1", phone: "+91 98765 43210", phone_e164: "+919876543210" },
          error: null,
        }),
        update: (row: Record<string, unknown>) => {
          mocks.updates.push(row);
          return { eq: () => ({ eq: async () => ({ error: null }) }) };
        },
        insert: async (row: Record<string, unknown>) => {
          mocks.inserts.push({ table, row });
          return { error: null };
        },
      };
      return query;
    },
  }),
}));

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api", { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ orgId: "org-1", visitorId: "visitor-1" }) }
  );
}

beforeEach(() => {
  mocks.inserts.length = 0;
  mocks.updates.length = 0;
});

describe("WhatsApp quick connect status", () => {
  it("records the click as initiated, not sent", async () => {
    const response = await patch({ leadStatus: "whatsapp_initiated" });

    expect(response.status).toBe(200);
    expect(mocks.updates[0]).toMatchObject({ lead_status: "whatsapp_initiated" });
    expect(mocks.inserts).toEqual([
      expect.objectContaining({
        table: "notification_logs",
        row: expect.objectContaining({ channel: "whatsapp", status: "initiated" }),
      }),
    ]);
  });

  it("no longer accepts the old sent status", async () => {
    const response = await patch({ leadStatus: "whatsapp_sent" });

    expect(response.status).toBe(400);
    expect(mocks.updates).toHaveLength(0);
    expect(mocks.inserts).toHaveLength(0);
  });
});
