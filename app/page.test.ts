import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`redirect:${path}`);
});

vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser } }),
}));

import HomePage from "./page";

describe("home page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends signed-in staff to their projects", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    await expect(HomePage()).rejects.toThrow("redirect:/organizations");
  });

  it("sends everyone else to login", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    await expect(HomePage()).rejects.toThrow("redirect:/login");
  });
});
