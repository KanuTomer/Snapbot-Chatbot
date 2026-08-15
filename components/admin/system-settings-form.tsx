"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { updateSystemSettingAction } from "@/lib/actions/admin/billing";
import type { GeminiModelOption } from "@/lib/gemini/list-models";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SystemSettingsFormProps = {
  maintenanceMode: boolean;
  trialDays: number;
  defaultModel: string;
  supportEmail: string;
  models: GeminiModelOption[];
  modelsError?: string;
};

export function SystemSettingsForm({
  maintenanceMode,
  trialDays,
  defaultModel,
  supportEmail,
  models,
  modelsError,
}: SystemSettingsFormProps) {
  const editorKey = [
    maintenanceMode ? "maintenance" : "active",
    trialDays,
    defaultModel,
    supportEmail,
  ].join(":");

  return (
    <SystemSettingsEditor
      key={editorKey}
      maintenanceMode={maintenanceMode}
      trialDays={trialDays}
      defaultModel={defaultModel}
      supportEmail={supportEmail}
      models={models}
      modelsError={modelsError}
    />
  );
}

function SystemSettingsEditor({
  maintenanceMode: initialMaintenance,
  trialDays: initialTrialDays,
  defaultModel: initialModel,
  supportEmail: initialEmail,
  models,
  modelsError,
}: SystemSettingsFormProps) {
  const [pending, startTransition] = useTransition();
  const [maintenanceMode, setMaintenanceMode] = useState(initialMaintenance);
  const [trialDays, setTrialDays] = useState(String(initialTrialDays));
  const [defaultModel, setDefaultModel] = useState(initialModel);
  const [supportEmail, setSupportEmail] = useState(initialEmail);

  const modelOptions = useMemo(() => {
    const ids = new Set(models.map((model) => model.id));
    const options = [...models];
    if (initialModel && !ids.has(initialModel)) {
      options.unshift({
        id: initialModel,
        displayName: `${initialModel} (saved)`,
      });
    }
    return options;
  }, [models, initialModel]);

  const modelSelectDisabled = pending || Boolean(modelsError) || models.length === 0;

  function save(key: string, value: unknown, onSuccess?: () => void) {
    startTransition(async () => {
      const result = await updateSystemSettingAction(key, value);
      if (result.success) {
        onSuccess?.();
        toast.success("Saved");
      } else {
        toast.error(result.error ?? "Failed");
      }
    });
  }

  return (
    <div className="max-w-md space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Label>Maintenance mode</Label>
          <p className="text-xs text-muted-foreground">Blocks billable actions</p>
        </div>
        <Button
          variant={maintenanceMode ? "destructive" : "outline"}
          size="sm"
          disabled={pending}
          onClick={() => {
            const next = !maintenanceMode;
            save("maintenance_mode", next, () => setMaintenanceMode(next));
          }}
        >
          {maintenanceMode ? "On — click to disable" : "Off — click to enable"}
        </Button>
      </div>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const days = Number(trialDays);
          save("trial_duration_days", days);
        }}
      >
        <Label htmlFor="trialDays">Trial duration (days)</Label>
        <div className="flex gap-2">
          <Input
            id="trialDays"
            name="trialDays"
            type="number"
            value={trialDays}
            onChange={(e) => setTrialDays(e.target.value)}
            min={1}
          />
          <Button type="submit" size="sm" disabled={pending}>
            Save
          </Button>
        </div>
      </form>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          save("default_ai_model", defaultModel);
        }}
      >
        <Label htmlFor="model">Default AI model</Label>
        <p className="text-xs text-muted-foreground">
          Used for managed-plan chat and FAQ generation
        </p>
        {modelsError ? (
          <p className="text-xs text-destructive">{modelsError}</p>
        ) : null}
        <div className="flex gap-2">
          <select
            id="model"
            name="model"
            className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            value={defaultModel}
            disabled={modelSelectDisabled}
            onChange={(e) => setDefaultModel(e.target.value)}
          >
            {modelOptions.length === 0 ? (
              <option value="">No models available</option>
            ) : (
              modelOptions.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.displayName} ({model.id})
                </option>
              ))
            )}
          </select>
          <Button type="submit" size="sm" disabled={modelSelectDisabled}>
            Save
          </Button>
        </div>
        {modelsError ? (
          <p className="text-xs text-muted-foreground">
            Add a platform Gemini key in{" "}
            <Link
              href="/admin/provider-keys"
              className="text-primary underline-offset-4 hover:underline"
            >
              Provider Keys
            </Link>
            .
          </p>
        ) : null}
      </form>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          save("support_email", supportEmail);
        }}
      >
        <Label htmlFor="email">Support email</Label>
        <div className="flex gap-2">
          <Input
            id="email"
            name="email"
            type="email"
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={pending}>
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}
