"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  WIDGET_ICON_LABELS,
  WIDGET_ICON_PRESETS,
  WIDGET_ICON_SVGS,
  type WidgetIconPreset,
} from "@/lib/widget/icons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type WidgetIconPickerProps = {
  preset: WidgetIconPreset;
  iconUrl: string | null;
  onPresetChange: (preset: WidgetIconPreset) => void;
  onIconUrlChange: (url: string | null) => void;
  onUpload: (file: File) => Promise<void>;
  disabled?: boolean;
  uploading?: boolean;
};

export function WidgetIconPicker({
  preset,
  iconUrl,
  onPresetChange,
  onIconUrlChange,
  onUpload,
  disabled,
  uploading,
}: WidgetIconPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    try {
      await onUpload(file);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to upload icon"
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {WIDGET_ICON_PRESETS.map((id) => {
          const selected = !iconUrl && preset === id;
          return (
            <button
              key={id}
              type="button"
              disabled={disabled}
              suppressHydrationWarning
              onClick={() => {
                onPresetChange(id);
                onIconUrlChange(null);
              }}
              className={cn(
                "flex flex-col items-center gap-2 rounded-lg border p-3 transition-colors",
                selected
                  ? "border-primary ring-2 ring-primary/20"
                  : "border-border hover:border-primary/40"
              )}
            >
              <span
                className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"
                dangerouslySetInnerHTML={{ __html: WIDGET_ICON_SVGS[id] }}
              />
              <span className="text-center text-[10px] leading-tight font-medium">
                {WIDGET_ICON_LABELS[id]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        <Label>Custom icon (PNG or SVG, max 500KB)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/svg+xml"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="size-4" />
            {uploading ? "Uploading..." : "Upload custom icon"}
          </Button>
          {iconUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onIconUrlChange(null)}
            >
              Remove custom
            </Button>
          )}
        </div>
        {iconUrl && (
          <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={iconUrl}
              alt="Custom widget icon"
              className="size-10 object-contain"
            />
            <span className="truncate text-xs text-muted-foreground">
              {iconUrl}
            </span>
          </div>
        )}
        {uploadError && (
          <p className="text-sm text-destructive">{uploadError}</p>
        )}
      </div>
    </div>
  );
}
