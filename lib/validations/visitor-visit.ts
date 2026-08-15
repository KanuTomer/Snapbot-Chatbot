import { z } from "zod";

export const visitorVisitSchema = z.object({
  anonymousCookie: z.string().min(1).max(200),
  referrer: z.string().max(2000).optional().nullable(),
  landingPage: z.string().max(2000).optional().nullable(),
  currentPage: z.string().max(2000).optional().nullable(),
  language: z.string().max(50).optional().nullable(),
  timezone: z.string().max(100).optional().nullable(),
  userAgent: z.string().max(1000).optional().nullable(),
});

export type VisitorVisitInput = z.infer<typeof visitorVisitSchema>;
