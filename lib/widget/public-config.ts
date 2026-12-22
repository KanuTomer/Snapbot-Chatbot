import {
  DEFAULT_WELCOME_MESSAGE,
  DEFAULT_WIDGET_SETTINGS,
  isWidgetOpenAnimation,
} from "@/lib/widget/constants";
import type { WidgetIconPreset } from "@/lib/widget/icons";
import { resolveThemeColors } from "@/lib/widget/themes";
import type {
  WidgetBranding,
  WidgetPublicConfig,
  WidgetSettings,
  WidgetSuggestedFaq,
} from "@/types";

export type WidgetDisplaySettings = Pick<
  WidgetSettings,
  | "title"
  | "theme"
  | "customColors"
  | "colorMode"
  | "darkColors"
  | "iconPreset"
  | "iconUrl"
  | "welcomeMessage"
  | "launcherHint"
  | "openAnimation"
>;

/**
 * The config widget.js renders. Shared by the public config API and the
 * dashboard's live preview, so the preview shows exactly what visitors get.
 */
export function toWidgetPublicConfig(
  settings: WidgetDisplaySettings,
  extras: { suggestedFaqs: WidgetSuggestedFaq[]; branding?: WidgetBranding }
): WidgetPublicConfig {
  const theme = settings.theme || DEFAULT_WIDGET_SETTINGS.theme;
  return {
    title: settings.title || DEFAULT_WIDGET_SETTINGS.title,
    theme,
    colors: resolveThemeColors(theme, false, settings.customColors),
    colorMode: settings.colorMode,
    darkColors:
      settings.colorMode === "auto"
        ? (settings.darkColors ?? resolveThemeColors("dark"))
        : null,
    icon: settings.iconUrl
      ? { type: "custom", url: settings.iconUrl }
      : {
          type: "preset",
          preset: (settings.iconPreset || DEFAULT_WIDGET_SETTINGS.iconPreset) as WidgetIconPreset,
        },
    welcomeMessage: settings.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
    launcherHint: settings.launcherHint?.trim() || null,
    suggestedFaqs: extras.suggestedFaqs,
    branding: extras.branding,
    animation: isWidgetOpenAnimation(settings.openAnimation)
      ? settings.openAnimation
      : DEFAULT_WIDGET_SETTINGS.openAnimation,
  };
}
