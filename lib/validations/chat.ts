import { z } from "zod";

export const chatRequestSchema = z.object({
  question: z
    .string()
    .min(1, "Question is required")
    .max(2000, "Question is too long"),
  browserLocale: z.string().max(20).optional(),
  /** Browser-tab scoped dashboard memory key. Ignored by public widget routes. */
  chatSessionId: z.string().uuid().optional(),
  importJobId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(10).optional(),
  threshold: z.number().min(0).max(1).optional(),
  /** A suggested-FAQ chip was clicked; answer with its stored answer. */
  fromFaq: z.boolean().optional(),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
