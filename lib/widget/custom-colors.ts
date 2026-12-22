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

/** A typed hex colour as `#rrggbb`, with or without `#`, or null while it's incomplete. */
export function parseHexColorInput(raw: string): string | null {
  const trimmed = raw.trim();
  const value = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return HEX_COLOR.test(value) ? value.toLowerCase() : null;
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

/**
 * White or near-black, whichever reads better on `background`. Mirrors
 * readableTextOn in public/widget.js so the Chat tester matches the widget.
 */
export function readableTextOn(background: string): "#fff" | "#171717" {
  let hex = background.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    hex = hex.split("").map((char) => char + char).join("");
  }
  if (!/^[0-9a-f]{6}$/i.test(hex)) return "#fff";
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  // Keep white while it has at least 3:1 contrast (every built-in theme);
  // below that, use #171717 if it reads better.
  const onWhite = 1.05 / (luminance + 0.05);
  const onDark = (luminance + 0.05) / 0.0586;
  return onWhite < 3 && onDark > onWhite ? "#171717" : "#fff";
}
