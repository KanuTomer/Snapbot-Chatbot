import { isMaintenanceMode } from "@/lib/system/settings";

const MAINTENANCE_MESSAGE =
  "SnapBot is temporarily under maintenance. Please try again later.";

/** Maintenance mode is the platform-wide off-switch for AI work. */
export class MaintenanceError extends Error {
  readonly status = 503;

  constructor() {
    super(MAINTENANCE_MESSAGE);
    this.name = "MaintenanceError";
  }

  toJSON() {
    return { error: "maintenance", message: this.message };
  }
}

export function isMaintenanceError(error: unknown): error is MaintenanceError {
  return error instanceof MaintenanceError;
}

export async function assertNotInMaintenance(): Promise<void> {
  if (await isMaintenanceMode()) throw new MaintenanceError();
}

export function maintenanceResponse(error: MaintenanceError) {
  return Response.json(error.toJSON(), { status: error.status });
}
