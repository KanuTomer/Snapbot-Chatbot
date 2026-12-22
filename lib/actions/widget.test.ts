import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  access: { role: "admin" } as { role: string } | null,
  currentKey: null as string | null,
  update: vi.fn(),
}));

vi.mock("@/lib/api/auth", () => ({ getOrgAccess: async () => mocks.access }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: { widget_key: mocks.currentKey }, error: null }),
        update: (values: unknown) => {
          mocks.update(values);
          return { eq: async () => ({ error: null }) };
        },
      };
      return query;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { generateWidgetKey } from "./widget";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.access = { role: "admin" };
  mocks.currentKey = null;
});

describe("generateWidgetKey", () => {
  it("lets any staff member create the first Site ID", async () => {
    const result = await generateWidgetKey("org-1");

    expect(result.success).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith({ widget_key: expect.stringMatching(/^wk_/) });
  });

  it("refuses a developer rotating an existing Site ID", async () => {
    mocks.currentKey = "wk_old";

    const result = await generateWidgetKey("org-1");

    expect(result).toEqual({ success: false, error: "Only SnapBot admins can rotate the Site ID" });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("lets a staff admin rotate it", async () => {
    mocks.access = { role: "owner" };
    mocks.currentKey = "wk_old";

    expect((await generateWidgetKey("org-1")).success).toBe(true);
    expect(mocks.update).toHaveBeenCalled();
  });

  it("refuses callers without staff access", async () => {
    mocks.access = null;

    expect((await generateWidgetKey("org-1")).success).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
