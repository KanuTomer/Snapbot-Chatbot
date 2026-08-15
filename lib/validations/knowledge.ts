import { z } from "zod";

export const knowledgeSearchSchema = z.object({
  query: z
    .string()
    .max(200, "Search query is too long")
    .optional()
    .transform((value) => value?.trim() ?? ""),
});

export type KnowledgeSearchInput = z.infer<typeof knowledgeSearchSchema>;

export function escapeIlikePattern(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}
