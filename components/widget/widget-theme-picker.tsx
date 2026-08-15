"use client";

import { cn } from "@/lib/utils";
import { DEFAULT_CUSTOM_COLORS } from "@/lib/widget/custom-colors";
import {
  WIDGET_THEME_IDS,
  WIDGET_THEME_LABELS,
  resolveThemeColors,
  type WidgetThemeId,
} from "@/lib/widget/themes";
import type { WidgetThemeColors } from "@/types";

type WidgetThemePickerProps = {
  value: WidgetThemeId;
  customColors?: WidgetThemeColors | null;
  onChange: (theme: WidgetThemeId) => void;
  disabled?: boolean;
};

export function WidgetThemePicker({
  value,
  customColors,
  onChange,
  disabled,
}: WidgetThemePickerProps) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {WIDGET_THEME_IDS.map((themeId) => {
        const colors =
          themeId === "custom"
            ? resolveThemeColors("custom", false, customColors ?? DEFAULT_CUSTOM_COLORS)
            : resolveThemeColors(themeId);
        const selected = value === themeId;

        return (
            <button
              key={themeId}
              type="button"
              disabled={disabled}
              suppressHydrationWarning
              onClick={() => onChange(themeId)}
            className={cn(
              "flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-colors",
              selected
                ? "border-primary ring-2 ring-primary/20"
                : "border-border hover:border-primary/40"
            )}
          >
            <div className="flex w-full gap-1">
              <span
                className="h-4 flex-1 rounded-sm"
                style={{ background: colors.header }}
              />
              <span
                className="h-4 w-4 rounded-sm"
                style={{ background: colors.button }}
              />
              <span
                className="h-4 w-4 rounded-sm"
                style={{ background: colors.accent }}
              />
            </div>
            <span className="text-xs font-medium">
              {WIDGET_THEME_LABELS[themeId]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
