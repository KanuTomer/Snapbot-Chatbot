import {
  buildCustomThemeColors,
  DEFAULT_CUSTOM_COLORS,
  isWidgetThemeColors,
} from "@/lib/widget/custom-colors";
import type { WidgetThemeColors } from "@/types";

export type WidgetThemeId =
  | "light"
  | "dark"
  | "ocean_blue"
  | "emerald"
  | "purple"
  | "sunset_orange"
  | "custom";

export const WIDGET_THEME_IDS: WidgetThemeId[] = [
  "light",
  "dark",
  "ocean_blue",
  "emerald",
  "purple",
  "sunset_orange",
  "custom",
];

export const WIDGET_PRESET_THEME_IDS = WIDGET_THEME_IDS.filter(
  (id): id is Exclude<WidgetThemeId, "custom"> => id !== "custom"
);

export const WIDGET_THEMES: Record<
  Exclude<WidgetThemeId, "custom">,
  WidgetThemeColors
> = {
  light: {
    header: "#171717",
    userBubble: "#171717",
    button: "#171717",
    accent: "#171717",
    panelBg: "#ffffff",
    botBubble: "#ffffff",
    text: "#171717",
    border: "#e5e5e5",
    messagesBg: "#fafafa",
  },
  dark: {
    header: "#262626",
    userBubble: "#404040",
    button: "#404040",
    accent: "#a3a3a3",
    panelBg: "#171717",
    botBubble: "#262626",
    text: "#fafafa",
    border: "#404040",
    messagesBg: "#0a0a0a",
  },
  ocean_blue: {
    header: "#0369a1",
    userBubble: "#0284c7",
    button: "#0284c7",
    accent: "#0ea5e9",
    panelBg: "#f0f9ff",
    botBubble: "#ffffff",
    text: "#0c4a6e",
    border: "#bae6fd",
    messagesBg: "#e0f2fe",
  },
  emerald: {
    header: "#047857",
    userBubble: "#059669",
    button: "#059669",
    accent: "#10b981",
    panelBg: "#ecfdf5",
    botBubble: "#ffffff",
    text: "#064e3b",
    border: "#a7f3d0",
    messagesBg: "#d1fae5",
  },
  purple: {
    header: "#7c3aed",
    userBubble: "#8b5cf6",
    button: "#8b5cf6",
    accent: "#a78bfa",
    panelBg: "#faf5ff",
    botBubble: "#ffffff",
    text: "#4c1d95",
    border: "#ddd6fe",
    messagesBg: "#ede9fe",
  },
  sunset_orange: {
    header: "#c2410c",
    userBubble: "#ea580c",
    button: "#ea580c",
    accent: "#f97316",
    panelBg: "#fff7ed",
    botBubble: "#ffffff",
    text: "#7c2d12",
    border: "#fed7aa",
    messagesBg: "#ffedd5",
  },
};

export const WIDGET_THEME_LABELS: Record<WidgetThemeId, string> = {
  light: "Light",
  dark: "Dark",
  ocean_blue: "Ocean Blue",
  emerald: "Emerald",
  purple: "Purple",
  sunset_orange: "Sunset Orange",
  custom: "Custom",
};

/** @deprecated Legacy theme id; maps to light */
export type LegacyWidgetThemeId = "auto";

export function resolveThemeColors(
  themeId: WidgetThemeId | LegacyWidgetThemeId | string,
  _prefersDark = false,
  customColors?: Partial<WidgetThemeColors> | null
): WidgetThemeColors {
  // Kept in the public signature for callers using the legacy theme resolver.
  void _prefersDark;

  if (themeId === "auto") {
    return WIDGET_THEMES.light;
  }

  if (themeId === "custom") {
    if (customColors && isWidgetThemeColors(customColors)) {
      return customColors;
    }
    return buildCustomThemeColors(customColors ?? DEFAULT_CUSTOM_COLORS);
  }

  if (themeId in WIDGET_THEMES) {
    return WIDGET_THEMES[themeId as keyof typeof WIDGET_THEMES];
  }

  return WIDGET_THEMES.light;
}

export function isWidgetThemeId(value: string): value is WidgetThemeId {
  return WIDGET_THEME_IDS.includes(value as WidgetThemeId);
}
