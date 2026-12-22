"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Play, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WidgetPublicConfig } from "@/types";

// A plain stand-in web page with the real widget script in preview mode.
// Relative URLs in srcdoc resolve against this page, so /widget.js is ours.
const PREVIEW_DOCUMENT = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; height: 100%; font-family: system-ui, sans-serif; background: #f4f4f5; }
  .bar { height: 48px; background: #fff; border-bottom: 1px solid #e4e4e7; display: flex; align-items: center; gap: 12px; padding: 0 20px; }
  .logo { width: 88px; height: 14px; border-radius: 4px; background: #d4d4d8; }
  .nav { margin-left: auto; display: flex; gap: 10px; }
  .nav i { width: 44px; height: 10px; border-radius: 4px; background: #e4e4e7; }
  .page { max-width: 640px; margin: 32px auto; padding: 0 20px; }
  .hero { height: 22px; width: 60%; border-radius: 6px; background: #d4d4d8; margin-bottom: 16px; }
  .line { height: 10px; border-radius: 4px; background: #e4e4e7; margin: 10px 0; }
  .card { height: 120px; border-radius: 12px; background: #fff; border: 1px solid #e4e4e7; margin-top: 24px; }
</style></head>
<body>
  <div class="bar"><div class="logo"></div><div class="nav"><i></i><i></i><i></i></div></div>
  <div class="page">
    <div class="hero"></div>
    <div class="line"></div><div class="line" style="width:92%"></div><div class="line" style="width:80%"></div>
    <div class="card"></div><div class="card"></div>
  </div>
  <script src="/widget.js" data-preview="true" data-org-id="preview" data-widget-key="preview"></script>
</body></html>`;

type PreviewMessage = {
  type: string;
  config?: WidgetPublicConfig;
  theme?: "light" | "dark" | "auto";
};

const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 780;

/**
 * The real widget, as visitors see it, driven by the unsaved draft settings.
 * Chat in the preview gets a canned reply; nothing is sent to the API.
 */
export function WidgetLivePreview({ config }: { config: WidgetPublicConfig }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const openedOnce = useRef(false);
  const lastAnimation = useRef(config.animation);
  const [ready, setReady] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewDark, setPreviewDark] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [phoneScale, setPhoneScale] = useState(1);

  // The phone frame keeps a real phone's viewport and is scaled to fit the box.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      setPhoneScale(
        Math.min(1, box.clientWidth / PHONE_WIDTH, box.clientHeight / PHONE_HEIGHT)
      );
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  function post(message: PreviewMessage) {
    frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "snapbot-preview:ready") setReady(true);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Send the draft on load and after each edit (debounced). Open the panel
  // the first time, and replay the animation when it's changed.
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      post({ type: "snapbot-preview:config", config });
      if (!openedOnce.current) {
        openedOnce.current = true;
        post({ type: "snapbot-preview:toggle" });
      } else if (lastAnimation.current !== config.animation) {
        post({ type: "snapbot-preview:replay" });
      }
      lastAnimation.current = config.animation;
    }, 150);
    return () => window.clearTimeout(timer);
  }, [ready, config]);

  // The sample page is light, so dark colours are tried with a button.
  const showDark = config.colorMode === "auto" && previewDark;
  useEffect(() => {
    if (ready) post({ type: "snapbot-preview:theme", theme: showDark ? "dark" : "auto" });
  }, [ready, showDark]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="Preview width">
          {(
            [
              { id: "desktop", label: "Desktop", icon: Monitor },
              { id: "mobile", label: "Mobile", icon: Smartphone },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={device === id ? "secondary" : "ghost"}
              aria-pressed={device === id}
              onClick={() => setDevice(id)}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Button>
          ))}
        </div>
        {config.colorMode === "auto" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={previewDark}
            onClick={() => setPreviewDark((value) => !value)}
          >
            {previewDark ? "Show light" : "Show dark"}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!ready}
          onClick={() => post({ type: "snapbot-preview:toggle" })}
        >
          <Play className="size-4" aria-hidden />
          Open / close
        </Button>
      </div>
      {/* Fits the sticky preview card on screen: its 5rem sticky offset plus
          the card header, controls and note take about 19rem. */}
      <div
        ref={boxRef}
        className="relative h-[min(560px,calc(100vh-19rem))] min-h-[380px] overflow-hidden rounded-xl border bg-muted/40"
      >
        <iframe
          ref={frameRef}
          title="Widget preview"
          srcDoc={PREVIEW_DOCUMENT}
          className={cn(
            "border-0",
            device === "desktop" && "size-full",
            device === "mobile" && "absolute top-0 left-1/2 origin-top"
          )}
          style={
            device === "mobile"
              ? {
                  width: PHONE_WIDTH,
                  height: PHONE_HEIGHT,
                  transform: `translateX(-50%) scale(${phoneScale})`,
                }
              : undefined
          }
        />
      </div>
      <p className="text-xs text-muted-foreground">
        This is the real widget on a sample page. Messages typed here get a
        preview reply; try real answers in the Chat tester.
      </p>
    </div>
  );
}
