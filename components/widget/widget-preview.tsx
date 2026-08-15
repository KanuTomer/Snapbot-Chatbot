"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { DEFAULT_WELCOME_MESSAGE } from "@/lib/widget/constants";
import { WIDGET_ICON_SVGS } from "@/lib/widget/icons";
import { resolveThemeColors } from "@/lib/widget/themes";
import { Button } from "@/components/ui/button";
import type {
  WidgetIconPreset,
  WidgetSuggestedFaq,
  WidgetThemeColors,
  WidgetThemeId,
} from "@/types";

type WidgetPreviewProps = {
  title: string;
  theme: WidgetThemeId;
  customColors?: WidgetThemeColors | null;
  iconPreset: WidgetIconPreset;
  iconUrl: string | null;
  welcomeMessage: string | null;
  launcherHint?: string | null;
  suggestedFaqs: WidgetSuggestedFaq[];
  showPoweredBy?: boolean;
  poweredByText?: string | null;
  poweredByUrl?: string | null;
};

export function WidgetPreview({
  title,
  theme,
  customColors,
  iconPreset,
  iconUrl,
  welcomeMessage,
  launcherHint,
  suggestedFaqs,
  showPoweredBy = false,
  poweredByText,
  poweredByUrl,
}: WidgetPreviewProps) {
  const [isOpen, setIsOpen] = useState(true);

  const colors = useMemo(
    () => resolveThemeColors(theme, false, customColors),
    [theme, customColors]
  );

  const displayFaqs = suggestedFaqs.slice(0, 3);
  const showChips = displayFaqs.length >= 2;
  const footerLabel = poweredByText?.trim() || "Powered by SnapBot";
  const hintText = launcherHint?.trim();

  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">Live preview</p>
          <p className="text-xs text-muted-foreground">
            Visual only — embed script uses the live chat API
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsOpen((v) => !v)}
        >
          {isOpen ? (
            <>
              <EyeOff className="size-4" /> Launcher
            </>
          ) : (
            <>
              <Eye className="size-4" /> Open widget
            </>
          )}
        </Button>
      </div>

      <div
        className="relative rounded-xl border bg-muted/30 p-6"
        style={{ minHeight: 420 }}
      >
        {!isOpen && (
          <div className="absolute right-6 bottom-6 flex flex-col items-end gap-2">
            {hintText && (
              <span
                className="widget-preview-launcher-hint max-w-[200px] animate-bounce rounded-full px-3 py-1.5 text-center text-xs font-semibold text-white shadow-lg"
                style={{
                  background: colors.button,
                  boxShadow: `0 4px 20px ${colors.button}55`,
                }}
              >
                {hintText}
              </span>
            )}
            <button
              type="button"
              className="flex size-14 items-center justify-center rounded-full text-white shadow-lg"
              style={{ background: colors.button }}
              onClick={() => setIsOpen(true)}
            >
              {iconUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={iconUrl} alt="" className="size-8 object-contain" />
              ) : (
                <span
                  className="text-white"
                  dangerouslySetInnerHTML={{
                    __html: WIDGET_ICON_SVGS[iconPreset],
                  }}
                />
              )}
            </button>
          </div>
        )}

        {isOpen && (
          <div
            className="mx-auto flex h-[380px] w-full flex-col overflow-hidden rounded-2xl shadow-xl"
            style={{
              background: colors.panelBg,
              border: `1px solid ${colors.border}`,
              color: colors.text,
            }}
          >
            <div
              className="flex items-center justify-between px-4 py-3 text-white"
              style={{ background: colors.header }}
            >
              <h3 className="text-sm font-semibold">{title}</h3>
              <button
                type="button"
                className="text-white/90"
                onClick={() => setIsOpen(false)}
                aria-label="Close preview"
              >
                ×
              </button>
            </div>

            <div
              className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
              style={{ background: colors.messagesBg }}
            >
              <div
                className="max-w-[88%] self-start rounded-xl border px-3 py-2 text-sm"
                style={{
                  background: colors.botBubble,
                  borderColor: colors.border,
                  color: colors.text,
                }}
              >
                {welcomeMessage || DEFAULT_WELCOME_MESSAGE}
              </div>
            </div>

            <div
              className="space-y-2 border-t p-3"
              style={{
                borderColor: colors.border,
                background: colors.panelBg,
              }}
            >
              {showChips && (
                <div className="flex flex-wrap gap-1.5">
                  {displayFaqs.map((faq) => (
                    <span
                      key={faq.question}
                      className="rounded-full border px-2.5 py-1 text-xs"
                      style={{
                        borderColor: colors.border,
                        background: colors.botBubble,
                        color: colors.text,
                      }}
                    >
                      {faq.question}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <div
                  className="h-9 flex-1 rounded-lg border px-3 py-2 text-xs text-muted-foreground"
                  style={{
                    borderColor: colors.border,
                    background: colors.panelBg,
                    color: colors.text,
                  }}
                >
                  Ask a question...
                </div>
                <div
                  className="flex h-9 items-center rounded-lg px-4 text-xs font-medium text-white"
                  style={{ background: colors.button }}
                >
                  Send
                </div>
              </div>
              {showPoweredBy && (
                <p className="text-center text-[10px] opacity-70">
                  {poweredByUrl ? (
                    <a
                      href={poweredByUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {footerLabel}
                    </a>
                  ) : (
                    footerLabel
                  )}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
