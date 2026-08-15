import { z } from "zod";

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .max(20, "Phone must be 20 characters or less")
    .optional()
    .or(z.literal(""))
    .refine(
      (value) => !value || value.replace(/\D/g, "").length >= 7,
      "Enter a valid phone number"
    ),
  subject: z
    .string()
    .trim()
    .max(120, "Subject must be 120 characters or less")
    .optional()
    .or(z.literal("")),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters")
    .max(2000, "Message must be 2000 characters or less"),
  website: z.string().optional(),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;
