export type WidgetIconPreset =
  | "chat_bubble"
  | "robot"
  | "support_agent"
  | "message_square"
  | "sparkles_ai";

/** Presets shown in the widget settings picker (chat_bubble kept for legacy DB rows only) */
export const WIDGET_ICON_PRESETS: WidgetIconPreset[] = [
  "robot",
  "support_agent",
  "message_square",
  "sparkles_ai",
];

export const WIDGET_ICON_LABELS: Record<WidgetIconPreset, string> = {
  chat_bubble: "Chat Bubble",
  robot: "Robot",
  support_agent: "Support Agent",
  message_square: "Message Square",
  sparkles_ai: "Sparkles AI",
};

/** Inline SVG strings for vanilla widget.js (24x24 viewBox) */
export const WIDGET_ICON_SVGS: Record<WidgetIconPreset, string> = {
  chat_bubble:
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  robot:
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/></svg>',
  support_agent:
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  message_square:
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  sparkles_ai:
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.9 5.8L4 12l6.1 3.2L12 21l1.9-5.8L20 12l-6.1-3.2L12 3z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/></svg>',
};

export function isWidgetIconPreset(value: string): value is WidgetIconPreset {
  return value in WIDGET_ICON_SVGS;
}
