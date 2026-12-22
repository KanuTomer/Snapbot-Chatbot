import { z } from "zod";

export const staffInviteSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  role: z.enum(["admin", "developer"]),
  name: z
    .string()
    .trim()
    .max(80, "Names can be up to 80 characters")
    .optional()
    .transform((value) => value || null),
});

export const staffNameSchema = z
  .string()
  .trim()
  .max(80, "Names can be up to 80 characters")
  .transform((value) => value || null);

export type StaffInviteInput = z.infer<typeof staffInviteSchema>;
