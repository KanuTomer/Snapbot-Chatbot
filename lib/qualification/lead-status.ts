import { z } from "zod";

import type { LeadStatus } from "@/types";

export const LEAD_STATUSES: LeadStatus[] = [
  "new",
  "contacted",
  "whatsapp_initiated",
  "converted",
  "lost",
];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  whatsapp_initiated: "WhatsApp initiated",
  converted: "Converted",
  lost: "Lost",
};

export const LEAD_STATUS_BADGE_VARIANT: Record<
  LeadStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  new: "outline",
  contacted: "secondary",
  whatsapp_initiated: "secondary",
  converted: "default",
  lost: "destructive",
};

export const leadStatusUpdateSchema = z.object({
  leadStatus: z.enum([
    "new",
    "contacted",
    "whatsapp_initiated",
    "converted",
    "lost",
  ]),
  leadNotes: z.string().trim().max(2000).nullable().optional(),
});

export type LeadStatusUpdateInput = z.infer<typeof leadStatusUpdateSchema>;
