import { z } from "zod";

export const ragSearchSchema = z.object({
  query: z.string().min(1, "Query is required").max(2000, "Query is too long"),
  limit: z.number().int().min(1).max(20).optional().default(5),
  threshold: z.number().min(0).max(1).optional().default(0),
  importJobId: z.string().uuid().optional(),
});

export const ragIndexSchema = z.object({
  importJobId: z.string().uuid().optional(),
  importedPageId: z.string().uuid().optional(),
});

export type RagSearchInput = z.infer<typeof ragSearchSchema>;
export type RagIndexInput = z.infer<typeof ragIndexSchema>;
