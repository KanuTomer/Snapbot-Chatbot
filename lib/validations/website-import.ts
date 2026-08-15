import { z } from "zod";

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export const websiteImportSchema = z.object({
  url: z
    .string()
    .min(1, "URL is required")
    .transform(normalizeUrl)
    .pipe(z.url("Please enter a valid URL")),
});

export type WebsiteImportInput = z.infer<typeof websiteImportSchema>;
