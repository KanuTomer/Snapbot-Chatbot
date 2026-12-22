import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  staffRole: null as string | null,
  signOut: vi.fn(),
}));

vi.mock("@/lib/supabase/env", () => ({
  supabaseUrl: () => "https://example.supabase.co",
  supabasePublishableKey: () => "publishable",
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      limit: () => query,
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }),
    };
    return {
      auth: {
        getUser: async () => ({ data: { user: mocks.user } }),
        signOut: mocks.signOut,
      },
      rpc: async (name: string) => {
        expect(name).toBe("current_staff_role");
        return { data: mocks.staffRole, error: null };
      },
      from: () => query,
    };
  },
}));

import { updateSession } from "./middleware";

function request(path: string) {
  return new NextRequest(new URL(path, "https://app.example.com"));
}

function location(response: Response) {
  const value = response.headers.get("location");
  return value ? new URL(value).pathname : null;
}

beforeEach(() => {
  mocks.user = { id: "user-1", email: "dev@example.com" };
  mocks.staffRole = null;
  mocks.signOut.mockReset().mockResolvedValue({ error: null });
});

describe("updateSession staff check", () => {
  it("lets active staff through", async () => {
    mocks.staffRole = "developer";
    const response = await updateSession(request("/organizations"));

    expect(location(response)).toBeNull();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("signs out and blocks a signed-in user who is not active staff", async () => {
    const response = await updateSession(request("/organizations"));

    expect(location(response)).toBe("/no-access");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("answers API calls from non-staff with 403", async () => {
    const response = await updateSession(request("/api/organizations/x/chat"));

    expect(response.status).toBe(403);
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it("leaves the no-access page and auth links alone", async () => {
    for (const path of ["/no-access", "/auth/confirm", "/auth/callback"]) {
      const response = await updateSession(request(path));
      expect(location(response)).toBeNull();
    }
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("does not check signed-out visitors", async () => {
    mocks.user = null;
    const response = await updateSession(request("/"));

    expect(location(response)).toBeNull();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});

describe("updateSession admin pages", () => {
  it("lets a staff admin in on the Team role alone", async () => {
    mocks.staffRole = "admin";
    const response = await updateSession(request("/admin/ai"));

    expect(location(response)).toBeNull();
  });

  it("sends a developer back to the dashboard", async () => {
    mocks.staffRole = "developer";
    const response = await updateSession(request("/admin/team"));

    expect(location(response)).toBe("/dashboard");
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("signs out someone who is no longer on the staff list", async () => {
    const response = await updateSession(request("/admin"));

    expect(location(response)).toBe("/no-access");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("sends signed-out visitors to login", async () => {
    mocks.user = null;
    const response = await updateSession(request("/admin"));

    expect(location(response)).toBe("/login");
  });
});

describe("sign-up paths", () => {
  it.each(["/register", "/signup", "/signup/extra"])("redirects %s to sign-in", async (path) => {
    mocks.user = null;
    const response = await updateSession(request(path));

    expect(location(response)).toBe("/login");
  });
});
