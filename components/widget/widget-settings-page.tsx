"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { WidgetCustomColorsForm } from "@/components/widget/widget-custom-colors-form";
import { WidgetIconPicker } from "@/components/widget/widget-icon-picker";
import { WidgetLivePreview } from "@/components/widget/widget-live-preview";
import { WidgetSaveBar } from "@/components/widget/widget-save-bar";
import { WidgetThemePicker } from "@/components/widget/widget-theme-picker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  buildCustomThemeColors,
  DEFAULT_CUSTOM_COLORS,
} from "@/lib/widget/custom-colors";
import { WIDGET_OPEN_ANIMATIONS } from "@/lib/widget/constants";
import { toWidgetPublicConfig } from "@/lib/widget/public-config";
import { resolveThemeColors } from "@/lib/widget/themes";
import type {
  WidgetIconPreset,
  WidgetOpenAnimation,
  WidgetSettings,
  WidgetSuggestedFaq,
  WidgetColorMode,
  WidgetThemeColors,
  WidgetThemeId,
} from "@/types";

type WidgetSettingsPageProps = {
  orgId: string;
  initialSettings: WidgetSettings;
  initialSuggestedFaqs: WidgetSuggestedFaq[];
  canManage: boolean;
  canWhiteLabel: boolean;
};

export type DraftSettings = {
  title: string;
  theme: WidgetThemeId;
  iconPreset: WidgetIconPreset;
  iconUrl: string | null;
  welcomeMessage: string | null;
  launcherHint: string | null;
  showPoweredBy: boolean;
  poweredByText: string | null;
  poweredByUrl: string | null;
  customColors: WidgetThemeColors | null;
  colorMode: WidgetColorMode;
  darkColors: WidgetThemeColors | null;
  approvedOrigins: string[];
  openAnimation: WidgetOpenAnimation;
};

function customColorsEqual(
  a: WidgetThemeColors | null,
  b: WidgetThemeColors | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys: (keyof WidgetThemeColors)[] = [
    "header",
    "userBubble",
    "button",
    "accent",
    "panelBg",
    "botBubble",
    "text",
    "border",
    "messagesBg",
  ];
  return keys.every((key) => a[key] === b[key]);
}

function toDraft(settings: WidgetSettings): DraftSettings {
  return {
    title: settings.title,
    theme: (settings.theme as string) === "auto" ? "light" : settings.theme,
    iconPreset: settings.iconPreset,
    iconUrl: settings.iconUrl,
    welcomeMessage: settings.welcomeMessage,
    launcherHint: settings.launcherHint,
    showPoweredBy: settings.showPoweredBy,
    poweredByText: settings.poweredByText,
    poweredByUrl: settings.poweredByUrl,
    customColors: settings.customColors,
    colorMode: settings.colorMode,
    darkColors: settings.darkColors,
    approvedOrigins: settings.approvedOrigins,
    openAnimation: settings.openAnimation,
  };
}

function draftsEqual(a: DraftSettings, b: DraftSettings): boolean {
  return (
    a.title === b.title &&
    a.theme === b.theme &&
    a.iconPreset === b.iconPreset &&
    a.iconUrl === b.iconUrl &&
    a.welcomeMessage === b.welcomeMessage &&
    a.launcherHint === b.launcherHint &&
    a.showPoweredBy === b.showPoweredBy &&
    a.poweredByText === b.poweredByText &&
    a.poweredByUrl === b.poweredByUrl &&
    a.approvedOrigins.join("\n") === b.approvedOrigins.join("\n") &&
    a.openAnimation === b.openAnimation &&
    customColorsEqual(a.customColors, b.customColors) &&
    a.colorMode === b.colorMode &&
    customColorsEqual(a.darkColors, b.darkColors)
  );
}

/**
 * The draft to show after a save returns. If nothing changed while the save
 * ran, show the saved settings; otherwise keep the newer edits on screen.
 */
export function keepEditsMadeDuringSave(
  current: DraftSettings,
  sent: DraftSettings,
  saved: DraftSettings
): DraftSettings {
  return draftsEqual(current, sent) ? saved : current;
}

export function WidgetSettingsPageClient({
  orgId,
  initialSettings,
  initialSuggestedFaqs,
  canManage,
  canWhiteLabel,
}: WidgetSettingsPageProps) {
  const [savedDraft, setSavedDraft] = useState(() => toDraft(initialSettings));
  const [draft, setDraft] = useState(() => toDraft(initialSettings));
  // The saved row's `updated_at` this page last saw; saves send it back.
  const [savedVersion, setSavedVersion] = useState(initialSettings.updatedAt);
  const [suggestedFaqs, setSuggestedFaqs] = useState(initialSuggestedFaqs);
  const [saveAttemptStatus, setSaveAttemptStatus] = useState<
    "saving" | "error" | null
  >(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const isDirty = useMemo(
    () => !draftsEqual(draft, savedDraft),
    [draft, savedDraft]
  );
  // The same config the public API would serve for this draft.
  const previewConfig = useMemo(
    () =>
      toWidgetPublicConfig(
        {
          ...draft,
          customColors:
            draft.theme === "custom" ? draft.customColors ?? DEFAULT_CUSTOM_COLORS : null,
        },
        {
          suggestedFaqs,
          branding: canWhiteLabel
            ? {
                showPoweredBy: draft.showPoweredBy,
                poweredByText: draft.poweredByText,
                poweredByUrl: draft.poweredByUrl,
              }
            : undefined,
        }
      ),
    [draft, suggestedFaqs, canWhiteLabel]
  );
  const saveStatus = !isDirty
    ? "saved"
    : (saveAttemptStatus ?? "unsaved");

  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const updateDraft = useCallback(
    (partial: Partial<DraftSettings>) => {
      setDraft((prev) => ({ ...prev, ...partial }));
    },
    []
  );

  async function handleSave() {
    if (!canManage || saveAttemptStatus === "saving") return;
    // What this save sends. Edits made while it runs are kept (see below).
    const sent = draft;
    setSaveAttemptStatus("saving");
    setSaveError(null);

    try {
      const response = await fetch(
        `/api/organizations/${orgId}/widget/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: draft.title,
            theme: draft.theme,
            iconPreset: draft.iconPreset,
            iconUrl: draft.iconUrl,
            welcomeMessage: draft.welcomeMessage,
            launcherHint: draft.launcherHint?.trim() || null,
            expectedUpdatedAt: savedVersion,
            // Website addresses are edited on the Install page only.
            openAnimation: draft.openAnimation,
            customColors:
              draft.theme === "custom"
                ? draft.customColors ?? DEFAULT_CUSTOM_COLORS
                : null,
            colorMode: draft.colorMode,
            darkColors: draft.colorMode === "auto" ? draft.darkColors : null,
            ...(canWhiteLabel
              ? {
                  showPoweredBy: draft.showPoweredBy,
                  poweredByText: draft.poweredByText,
                  poweredByUrl: draft.poweredByUrl,
                }
              : {}),
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save settings");
      }

      const saved = data.settings as WidgetSettings;
      const next = toDraft(saved);
      setSavedDraft(next);
      // Keep anything typed while the save was running; it stays "Unsaved".
      setDraft((current) => keepEditsMadeDuringSave(current, sent, next));
      setSavedVersion(saved.updatedAt);
      setSaveAttemptStatus(null);
    } catch (err) {
      setSaveAttemptStatus("error");
      setSaveError(err instanceof Error ? err.message : "Failed to save");
    }
  }

  async function handleIconUpload(file: File) {
    if (!canManage) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(
        `/api/organizations/${orgId}/widget/icon`,
        { method: "POST", body: formData }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Upload failed");
      }
      updateDraft({ iconUrl: data.iconUrl as string });
      if (typeof data.updatedAt === "string") setSavedVersion(data.updatedAt);
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    async function refreshFaqs() {
      try {
        const response = await fetch(
          `/api/organizations/${orgId}/widget/settings`
        );
        if (!response.ok) return;
        const data = await response.json();
        setSuggestedFaqs(data.suggestedFaqs ?? []);
      } catch {
        setLoadError("Could not load suggested FAQs for preview.");
      }
    }
    refreshFaqs();
  }, [orgId]);

  return (
    <div className="space-y-6">
      {loadError && (
        <Alert variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}

      {!canManage && (
        <Alert>
          <AlertDescription>
            You have read-only access. Only owners and admins can change widget
            settings.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-sm">Appearance</CardTitle>
              <CardDescription>
                Customize how the chat widget looks on your website
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="space-y-5 pt-4">
              <div className="space-y-2">
                <Label htmlFor="widget-title">Header title</Label>
                <Input
                  id="widget-title"
                  value={draft.title}
                  disabled={!canManage}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  maxLength={60}
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <Label>Theme</Label>
                <WidgetThemePicker
                  value={draft.theme}
                  customColors={draft.customColors}
                  disabled={!canManage}
                  onChange={(theme) =>
                    updateDraft({
                      theme,
                      customColors:
                        theme === "custom"
                          ? draft.customColors ??
                            buildCustomThemeColors(DEFAULT_CUSTOM_COLORS)
                          : null,
                    })
                  }
                />
                {draft.theme === "custom" && draft.customColors && (
                  <div className="pt-2">
                    <WidgetCustomColorsForm
                      value={draft.customColors}
                      disabled={!canManage}
                      onChange={(customColors) => updateDraft({ customColors })}
                    />
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="widget-color-mode">Dark mode</Label>
                <select
                  id="widget-color-mode"
                  className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                  value={draft.colorMode}
                  disabled={!canManage}
                  onChange={(event) => {
                    const colorMode = event.target.value as WidgetColorMode;
                    updateDraft({
                      colorMode,
                      darkColors:
                        colorMode === "auto"
                          ? draft.darkColors ?? resolveThemeColors("dark")
                          : null,
                    });
                  }}
                >
                  <option value="fixed">Off: always use the theme above</option>
                  <option value="auto">Follow the site: switch colours on dark pages</option>
                </select>
                <p className="text-xs text-muted-foreground">
                  Follows the site&apos;s own dark mode toggle as well as the visitor&apos;s browser
                  setting. See the Integration guide for the options.
                </p>
                {draft.colorMode === "auto" && draft.darkColors && (
                  <div className="pt-2">
                    <WidgetCustomColorsForm
                      value={draft.darkColors}
                      disabled={!canManage}
                      onChange={(darkColors) => updateDraft({ darkColors })}
                    />
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-2">
                <Label>Launcher icon</Label>
                <WidgetIconPicker
                  preset={draft.iconPreset}
                  iconUrl={draft.iconUrl}
                  disabled={!canManage}
                  uploading={uploading}
                  onPresetChange={(iconPreset) => updateDraft({ iconPreset })}
                  onIconUrlChange={(iconUrl) => updateDraft({ iconUrl })}
                  onUpload={handleIconUpload}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="launcher-hint">
                  Launcher hint{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Input
                  id="launcher-hint"
                  value={draft.launcherHint ?? ""}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateDraft({
                      launcherHint: e.target.value || null,
                    })
                  }
                  maxLength={50}
                  placeholder="Click me!"
                />
                <p className="text-xs text-muted-foreground">
                  Short animated text shown above the launcher on your site.
                  Leave empty to hide.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="open-animation">Opening animation</Label>
                <select
                  id="open-animation"
                  className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                  value={draft.openAnimation}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateDraft({
                      openAnimation: e.target.value as WidgetOpenAnimation,
                    })
                  }
                >
                  {WIDGET_OPEN_ANIMATIONS.map((animation) => (
                    <option key={animation.id} value={animation.id}>
                      {animation.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  How the chat opens and closes. Visitors who prefer reduced
                  motion always get no animation.
                </p>
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="welcome-message">Welcome message</Label>
                <Textarea
                  id="welcome-message"
                  value={draft.welcomeMessage ?? ""}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateDraft({
                      welcomeMessage: e.target.value || null,
                    })
                  }
                  rows={2}
                  maxLength={200}
                  placeholder="Hi! Ask me anything about our website content."
                />
              </div>

              <Separator />

              <p className="text-xs text-muted-foreground">
                Website addresses the widget may load on are set on the{" "}
                <Link
                  href={`/organizations/${orgId}/integration`}
                  className="font-medium text-foreground underline"
                >
                  Install
                </Link>{" "}
                page.
              </p>
            </CardContent>
          </Card>

          {canWhiteLabel && (
            <Card size="sm">
              <CardHeader>
                <CardTitle className="text-sm">Branding</CardTitle>
                <CardDescription>
                  Optional powered-by footer on the embedded widget
                </CardDescription>
              </CardHeader>
              <Separator />
              <CardContent className="space-y-4 pt-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.showPoweredBy}
                    disabled={!canManage}
                    onChange={(e) =>
                      updateDraft({ showPoweredBy: e.target.checked })
                    }
                    className="size-4 rounded border"
                  />
                  Show powered-by footer
                </label>
                {draft.showPoweredBy && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="powered-by-text">Footer text</Label>
                      <Input
                        id="powered-by-text"
                        value={draft.poweredByText ?? ""}
                        disabled={!canManage}
                        onChange={(e) =>
                          updateDraft({
                            poweredByText: e.target.value || null,
                          })
                        }
                        maxLength={40}
                        placeholder="Your company name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="powered-by-url">Footer link (optional)</Label>
                      <Input
                        id="powered-by-url"
                        type="url"
                        value={draft.poweredByUrl ?? ""}
                        disabled={!canManage}
                        onChange={(e) =>
                          updateDraft({
                            poweredByUrl: e.target.value || null,
                          })
                        }
                        placeholder="https://example.com"
                      />
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-sm">Suggested FAQs</CardTitle>
              <CardDescription>
                The top 3 FAQs from your published set appear as clickable chips
                in the widget.
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="space-y-3 pt-4">
              {suggestedFaqs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No published FAQs yet. Publish a FAQ set to show suggestions in
                  the widget.
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {suggestedFaqs.map((faq, i) => (
                    <li key={faq.question} className="rounded-md border px-3 py-2">
                      <span className="font-medium text-muted-foreground">#{i + 1}</span>{" "}
                      {faq.question}
                    </li>
                  ))}
                </ul>
              )}
              <Button variant="outline" size="sm" render={<Link href={`/organizations/${orgId}/faqs`} />}>
                Manage FAQs
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-sm">Preview</CardTitle>
              <CardDescription>
                Changes update instantly before saving
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="pt-4">
              <WidgetLivePreview config={previewConfig} />
            </CardContent>
          </Card>
        </div>
      </div>

      {canManage && (
        <WidgetSaveBar
          status={saveStatus}
          error={saveError}
          onSave={handleSave}
          disabled={!isDirty || saveAttemptStatus === "saving"}
        />
      )}
    </div>
  );
}
