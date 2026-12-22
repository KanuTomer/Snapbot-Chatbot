import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ maintenance: false }));

vi.mock("@/lib/system/settings", () => ({
  isMaintenanceMode: async () => mocks.maintenance,
}));

import { assertNotInMaintenance, isMaintenanceError, maintenanceResponse } from "./maintenance";

beforeEach(() => {
  mocks.maintenance = false;
});

describe("assertNotInMaintenance", () => {
  it("lets work through when maintenance mode is off", async () => {
    await expect(assertNotInMaintenance()).resolves.toBeUndefined();
  });

  it("blocks with a 503 while maintenance mode is on", async () => {
    mocks.maintenance = true;

    const error = await assertNotInMaintenance().catch((caught: unknown) => caught);

    expect(isMaintenanceError(error)).toBe(true);
    const response = maintenanceResponse(error as Parameters<typeof maintenanceResponse>[0]);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: "maintenance" });
  });
});
