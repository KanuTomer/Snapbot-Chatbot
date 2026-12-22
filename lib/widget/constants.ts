import type { WidgetOpenAnimation, WidgetSettings } from "@/types";

/** Opening animations, in the order the settings page lists them. */
export const WIDGET_OPEN_ANIMATIONS: { id: WidgetOpenAnimation; label: string }[] = [
  { id: "reveal", label: "Reveal from the launcher" },
  { id: "pop", label: "Pop" },
  { id: "slide", label: "Slide up" },
  { id: "fade", label: "Fade" },
  { id: "none", label: "None" },
];

export function isWidgetOpenAnimation(value: unknown): value is WidgetOpenAnimation {
  return WIDGET_OPEN_ANIMATIONS.some((animation) => animation.id === value);
}

export const DEFAULT_WELCOME_MESSAGE =
  "Hi! Ask me anything about our website content.";

export const DEFAULT_WIDGET_SETTINGS: Omit<
  WidgetSettings,
  "organizationId" | "createdAt" | "updatedAt"
> = {
  title: "Chat with us",
  theme: "light",
  iconPreset: "robot",
  iconUrl: null,
  chatModel: null,
  welcomeMessage: null,
  launcherHint: null,
  showPoweredBy: false,
  poweredByText: null,
  poweredByUrl: null,
  customColors: null,
  colorMode: "fixed",
  darkColors: null,
  approvedOrigins: [],
  openAnimation: "reveal",
};
