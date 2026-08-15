export { createOrganizationSchema } from "./auth";
export type { CreateOrganizationInput } from "./auth";

import { z } from "zod";

export const updateOrganizationSchema = z.object({
  name: z
    .string()
    .min(1, "Organization name is required")
    .max(100, "Name is too long"),
});

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
