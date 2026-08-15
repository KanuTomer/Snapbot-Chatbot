"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { WidgetCustomColorsForm } from "@/components/widget/widget-custom-colors-form";
import { WidgetIconPicker } from "@/components/widget/widget-icon-picker";
import { WidgetPreview } from "@/components/widget/widget-preview";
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
import type {
  WidgetIconPreset,
  WidgetSettings,
  WidgetSuggestedFaq,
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

type DraftSettings = {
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
  approvedOrigins: string[];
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
    approvedOrigins: settings.approvedOrigins,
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
    customColorsEqual(a.customColors, b.customColors)
  );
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
    if (!canManage) return;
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
            approvedOrigins: draft.approvedOrigins,
            customColors:
              draft.theme === "custom"
                ? draft.customColors ?? DEFAULT_CUSTOM_COLORS
                : null,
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

      const next = toDraft(data.settings as WidgetSettings);
      setSavedDraft(next);
      setDraft(next);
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

              <div className="space-y-2">
                <Label htmlFor="approved-origins">Approved website addresses</Label>
                <Textarea
                  id="approved-origins"
                  value={draft.approvedOrigins.join("\n")}
                  disabled={!canManage}
                  onChange={(event) =>
                    updateDraft({
                      approvedOrigins: event.target.value
                        .split(/\r?\n/)
                        .map((value) => value.trim())
                        .filter(Boolean),
                    })
                  }
                  rows={4}
                  placeholder={"https://example.com\nhttps://*.example.com\nhttp://localhost:3000"}
                />
                <p className="text-xs text-muted-foreground">
                  One address per line. HTTPS is required except for localhost.
                  Leaving this empty disables the public widget.
                </p>
              </div>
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
                        placeholder="Your agency name"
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
                        placeholder="https://your-agency.com"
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

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-sm">Preview</CardTitle>
              <CardDescription>
                Changes update instantly before saving
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="pt-4">
              <WidgetPreview
                title={draft.title}
                theme={draft.theme}
                customColors={draft.customColors}
                iconPreset={draft.iconPreset}
                iconUrl={draft.iconUrl}
                welcomeMessage={draft.welcomeMessage}
                launcherHint={draft.launcherHint}
                suggestedFaqs={suggestedFaqs}
                showPoweredBy={draft.showPoweredBy}
                poweredByText={draft.poweredByText}
                poweredByUrl={draft.poweredByUrl}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {canManage && (
        <WidgetSaveBar
          status={saveStatus}
          error={saveError}
          onSave={handleSave}
          disabled={!isDirty}
        />
      )}
    </div>
  );
}
