import { z } from "zod";

const optionalText = z.string().max(2000).optional().nullable();

export const visitorSessionSchema = z.object({
  anonymousCookie: z.string().min(1).max(200),
  sessionId: z.string().uuid().optional().nullable(),
  referrer: optionalText,
  landingPage: optionalText,
  currentPage: optionalText,
  language: z.string().max(50).optional().nullable(),
  timezone: z.string().max(100).optional().nullable(),
  userAgent: z.string().max(1000).optional().nullable(),
  browser: z.string().max(100).optional().nullable(),
  os: z.string().max(100).optional().nullable(),
  device: z.string().max(50).optional().nullable(),
  utmSource: z.string().max(500).optional().nullable(),
  utmMedium: z.string().max(500).optional().nullable(),
  utmCampaign: z.string().max(500).optional().nullable(),
  utmTerm: z.string().max(500).optional().nullable(),
  utmContent: z.string().max(500).optional().nullable(),
});

export type VisitorSessionInput = z.infer<typeof visitorSessionSchema>;
