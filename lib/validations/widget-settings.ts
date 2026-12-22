import { z } from "zod";

import { isWidgetIconPreset } from "@/lib/widget/icons";
import { WIDGET_THEME_IDS } from "@/lib/widget/themes";
import { normalizeApprovedWidgetOrigin } from "@/lib/widget/approved-origins";
import { isWidgetOpenAnimation } from "@/lib/widget/constants";

export const CHAT_MODEL_IDS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
] as const;

export const widgetThemeSchema = z.enum(WIDGET_THEME_IDS);

export const widgetIconPresetSchema = z
  .string()
  .refine(isWidgetIconPreset, "Invalid icon preset");

export const chatModelSchema = z.enum(CHAT_MODEL_IDS);

const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid hex color (#RRGGBB)");

export const widgetThemeColorsSchema = z.object({
  header: hexColorSchema,
  userBubble: hexColorSchema,
  button: hexColorSchema,
  accent: hexColorSchema,
  panelBg: hexColorSchema,
  botBubble: hexColorSchema,
  text: hexColorSchema,
  border: hexColorSchema,
  messagesBg: hexColorSchema,
});

export const updateWidgetSettingsSchema = z
  .object({
    title: z.string().min(1, "Title is required").max(60, "Title is too long"),
    theme: widgetThemeSchema,
    iconPreset: widgetIconPresetSchema,
    iconUrl: z.union([z.string().url("Invalid icon URL"), z.null()]).optional(),
    welcomeMessage: z
      .string()
      .max(200, "Welcome message is too long")
      .nullable()
      .optional(),
    launcherHint: z
      .string()
      .max(50, "Launcher hint must be 50 characters or less")
      .nullable()
      .optional(),
    showPoweredBy: z.boolean().optional(),
    poweredByText: z.string().max(40).nullable().optional(),
    poweredByUrl: z.union([z.string().url("Invalid URL"), z.null()]).optional(),
    customColors: widgetThemeColorsSchema.nullable().optional(),
    colorMode: z.enum(["fixed", "auto"]).optional(),
    darkColors: widgetThemeColorsSchema.nullable().optional(),
    openAnimation: z
      .string()
      .refine(isWidgetOpenAnimation, "Choose a supported opening animation")
      .optional(),
    approvedOrigins: z
      .array(
        z
          .string()
          .max(300)
          .refine(
            (value) => normalizeApprovedWidgetOrigin(value) !== null,
            "Use an HTTPS origin such as https://example.com, https://*.example.com, or explicit localhost"
          )
      )
      .max(25, "A maximum of 25 approved origins is supported")
      .optional(),
    /** The `updatedAt` the page loaded; see lib/utils/stale-save.ts. */
    expectedUpdatedAt: z.string().max(64).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.theme === "custom" && !data.customColors) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Custom colors are required when using the Custom theme",
        path: ["customColors"],
      });
    }
  });

export const createFaqSchema = z.object({
  question: z
    .string()
    .min(1, "Question is required")
    .max(120, "Question must be 120 characters or less for widget display"),
  answer: z
    .string()
    .min(1, "Answer is required")
    .max(5000, "Answer is too long"),
});

export const reorderFaqsSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1, "At least one FAQ is required"),
});

export type UpdateWidgetSettingsInput = z.infer<typeof updateWidgetSettingsSchema>;
export type CreateFaqInput = z.infer<typeof createFaqSchema>;
export type ReorderFaqsInput = z.infer<typeof reorderFaqsSchema>;
