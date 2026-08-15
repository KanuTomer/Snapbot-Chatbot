import type { WidgetThemeColors } from "@/types";

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export const DEFAULT_CUSTOM_COLORS: WidgetThemeColors = {
  header: "#4f46e5",
  userBubble: "#6366f1",
  button: "#6366f1",
  accent: "#818cf8",
  panelBg: "#ffffff",
  botBubble: "#f5f3ff",
  text: "#1e1b4b",
  border: "#c7d2fe",
  messagesBg: "#eef2ff",
};

export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

export function isWidgetThemeColors(value: unknown): value is WidgetThemeColors {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  const keys: (keyof WidgetThemeColors)[] = [
    "header",
    "userBubble",
    "button",
    "accent",
    "panelBg",
    "botBubble",
    "text",
    "border",
    "messagesBg",
  ];
  return keys.every(
    (key) => typeof obj[key] === "string" && isHexColor(obj[key] as string)
  );
}

export function buildCustomThemeColors(
  partial?: Partial<WidgetThemeColors> | null
): WidgetThemeColors {
  if (!partial) return { ...DEFAULT_CUSTOM_COLORS };
  return { ...DEFAULT_CUSTOM_COLORS, ...partial };
}
