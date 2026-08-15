import type { WidgetSettings } from "@/types";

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
  chatModel: "gemini-3.5-flash-lite",
  welcomeMessage: null,
  launcherHint: null,
  showPoweredBy: false,
  poweredByText: null,
  poweredByUrl: null,
  customColors: null,
  approvedOrigins: [],
};
