import { z } from "zod";

export const createApiTokenSchema = z.object({
  name: z
    .string()
    .min(1, "Name is required")
    .max(60, "Name is too long"),
});
