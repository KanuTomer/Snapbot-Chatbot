"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateSystemSettingAction } from "@/lib/actions/admin/platform";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type SystemSettingsSection = "maintenance" | "email";

type SystemSettingsFormProps = {
  /** Which settings this card shows. */
  sections: SystemSettingsSection[];
  maintenanceMode: boolean;
  supportEmail: string;
};

export function SystemSettingsForm({
  sections,
  maintenanceMode,
  supportEmail,
}: SystemSettingsFormProps) {
  const editorKey = [maintenanceMode ? "maintenance" : "active", supportEmail].join(":");

  return (
    <SystemSettingsEditor
      key={editorKey}
      sections={sections}
      maintenanceMode={maintenanceMode}
      supportEmail={supportEmail}
    />
  );
}

function SystemSettingsEditor({
  sections,
  maintenanceMode: initialMaintenance,
  supportEmail: initialEmail,
}: SystemSettingsFormProps) {
  const [pending, startTransition] = useTransition();
  const [maintenanceMode, setMaintenanceMode] = useState(initialMaintenance);
  const [supportEmail, setSupportEmail] = useState(initialEmail);
  const [confirmingMaintenance, setConfirmingMaintenance] = useState(false);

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
    <div className="space-y-6">
      {sections.includes("maintenance") && (
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Maintenance mode</Label>
            <p className="text-xs text-muted-foreground">
              Pauses all chatbots, imports, indexing and FAQ generation
            </p>
          </div>
          <Button
            variant={maintenanceMode ? "destructive" : "outline"}
            size="sm"
            disabled={pending}
            onClick={() => setConfirmingMaintenance(true)}
          >
            {maintenanceMode ? "On — click to disable" : "Off — click to enable"}
          </Button>
          <ConfirmDialog
            open={confirmingMaintenance}
            onOpenChange={setConfirmingMaintenance}
            title={maintenanceMode ? "Turn off maintenance mode?" : "Turn on maintenance mode?"}
            description={
              maintenanceMode
                ? "Every project's chatbot starts answering visitors again straight away."
                : "Every project's chatbot stops answering visitors, on every website, until you turn this off."
            }
            confirmLabel={maintenanceMode ? "Turn off" : "Turn on"}
            destructive={!maintenanceMode}
            onConfirm={() => {
              const next = !maintenanceMode;
              save("maintenance_mode", next, () => setMaintenanceMode(next));
            }}
          />
        </div>
      )}
      {sections.includes("email") && (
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
      )}
    </div>
  );
}
