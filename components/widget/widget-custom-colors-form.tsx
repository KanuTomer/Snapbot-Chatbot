"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import type { WidgetThemeColors } from "@/types";

const COLOR_FIELDS: {
  key: keyof WidgetThemeColors;
  label: string;
}[] = [
  { key: "header", label: "Header" },
  { key: "button", label: "Button / launcher" },
  { key: "userBubble", label: "User message bubble" },
  { key: "botBubble", label: "Bot message bubble" },
  { key: "accent", label: "Accent" },
  { key: "panelBg", label: "Panel background" },
  { key: "messagesBg", label: "Messages area" },
  { key: "text", label: "Text" },
  { key: "border", label: "Border" },
];

type WidgetCustomColorsFormProps = {
  value: WidgetThemeColors;
  onChange: (colors: WidgetThemeColors) => void;
  disabled?: boolean;
};

export function WidgetCustomColorsForm({
  value,
  onChange,
  disabled,
}: WidgetCustomColorsFormProps) {
  function updateField(key: keyof WidgetThemeColors, raw: string) {
    const normalized = raw.startsWith("#") ? raw : `#${raw}`;
    if (!/^#[0-9A-Fa-f]{6}$/.test(normalized)) return;
    onChange({ ...value, [key]: normalized });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {COLOR_FIELDS.map(({ key, label }) => (
        <div key={key} className="space-y-1">
          <Label htmlFor={`color-${key}`} className="text-xs">
            {label}
          </Label>
          <div className="flex items-center gap-2">
            <input
              id={`color-${key}`}
              type="color"
              value={value[key]}
              disabled={disabled}
              onChange={(e) => updateField(key, e.target.value)}
              className="size-9 cursor-pointer rounded border border-input bg-background p-0.5"
            />
            <Input
              value={value[key]}
              disabled={disabled}
              onChange={(e) => updateField(key, e.target.value)}
              className="h-9 font-mono text-xs uppercase"
              maxLength={7}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
