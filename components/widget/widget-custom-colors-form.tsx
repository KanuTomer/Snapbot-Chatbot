"use client";

import { useState } from "react";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { parseHexColorInput } from "@/lib/widget/custom-colors";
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
  function updateField(key: keyof WidgetThemeColors, color: string) {
    if (color !== value[key]) onChange({ ...value, [key]: color });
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
              onChange={(e) => {
                const color = parseHexColorInput(e.target.value);
                if (color) updateField(key, color);
              }}
              className="size-9 cursor-pointer rounded border border-input bg-background p-0.5"
            />
            <HexColorInput
              color={value[key]}
              label={label}
              disabled={disabled}
              onColor={(color) => updateField(key, color)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Lets a hex code be typed character by character: the text is kept as typed
 * and the colour updates once it is a complete `#rrggbb`. Leaving the field
 * with an incomplete value restores the current colour.
 */
function HexColorInput({
  color,
  label,
  disabled,
  onColor,
}: {
  color: string;
  label: string;
  disabled?: boolean;
  onColor: (color: string) => void;
}) {
  const [text, setText] = useState(color);
  const [shownColor, setShownColor] = useState(color);

  // Follow changes made elsewhere (swatch, theme switch, reset).
  if (color !== shownColor) {
    setShownColor(color);
    if (parseHexColorInput(text) !== color) setText(color);
  }

  return (
    <Input
      value={text}
      disabled={disabled}
      aria-label={`${label} hex colour`}
      aria-invalid={parseHexColorInput(text) ? undefined : true}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = parseHexColorInput(e.target.value);
        if (parsed) onColor(parsed);
      }}
      onBlur={() => {
        if (!parseHexColorInput(text)) setText(color);
      }}
      className="h-9 font-mono text-xs uppercase"
      maxLength={7}
    />
  );
}
