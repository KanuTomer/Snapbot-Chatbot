import { beforeEach, describe, expect, it, vi } from "vitest";

const createAdminClient = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));

import { callAdminRpc } from "@/lib/supabase/admin-rpc";

describe("callAdminRpc", () => {
  beforeEach(() => {
    createAdminClient.mockReset();
  });

  it("preserves the Supabase client binding", async () => {
    const client = {
      marker: "bound-client",
      rpc(this: { marker: string }, name: string, values: Record<string, unknown>) {
        return Promise.resolve({
          data: { marker: this.marker, name, values },
          error: null,
        });
      },
    };
    createAdminClient.mockReturnValue(client);

    await expect(callAdminRpc("prepare_widget_chat", { request: 1 })).resolves.toEqual({
      data: {
        marker: "bound-client",
        name: "prepare_widget_chat",
        values: { request: 1 },
      },
      error: null,
    });
  });
});
