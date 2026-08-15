import { z } from "zod";

export const generateFaqsSchema = z.object({
  importJobId: z.string().uuid().optional(),
  title: z.string().min(1, "Title is required").max(100, "Title is too long").optional(),
});

export const updateFaqSchema = z.object({
  question: z.string().min(1, "Question is required").max(500, "Question is too long"),
  answer: z.string().min(1, "Answer is required").max(5000, "Answer is too long"),
});

export const widgetFaqQuestionSchema = z
  .string()
  .min(1, "Question is required")
  .max(120, "Widget FAQ questions must be 120 characters or less");

export type GenerateFaqsInput = z.infer<typeof generateFaqsSchema>;
export type UpdateFaqInput = z.infer<typeof updateFaqSchema>;
