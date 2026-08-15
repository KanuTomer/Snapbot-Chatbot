import { z } from "zod";

export const widgetChatSchema = z.object({
  question: z
    .string()
    .min(1, "Question is required")
    .max(2000, "Question is too long"),
  browserLocale: z.string().max(20).optional(),
  sessionId: z.string().uuid().optional(),
  visitorId: z.string().uuid().optional(),
});

export type WidgetChatInput = z.infer<typeof widgetChatSchema>;
