"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  setProviderKeyActiveAction,
  updateProviderKeyAction,
} from "@/lib/actions/admin/platform";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ApiProvider } from "@/types";

type ProviderKeyRowProps = {
  provider: ApiProvider;
  name: string;
  purpose: string;
  configured: boolean;
  active: boolean;
  /** e.g. "Vertex AI service account". */
  connection?: string | null;
  updatedAtLabel?: string | null;
};

/** One platform provider: its status at a glance, with the key form only when replacing. */
export function ProviderKeyRow({
  provider,
  name,
  purpose,
  configured,
  active,
  connection,
  updatedAtLabel,
}: ProviderKeyRowProps) {
  const [editing, setEditing] = useState(!configured);
  const [pending, startTransition] = useTransition();
  const [confirmingOff, setConfirmingOff] = useState(false);
  const [formToSave, setFormToSave] = useState<HTMLFormElement | null>(null);

  function saveKey(form: HTMLFormElement) {
    const key = String(new FormData(form).get("apiKey") ?? "");
    startTransition(async () => {
      const result = await updateProviderKeyAction(provider, key);
      if (result.success) {
        toast.success(`${name} key saved`);
        form.reset();
        setEditing(false);
      } else {
        toast.error(result.error ?? "Couldn't save the key");
      }
    });
  }

  function toggleActive() {
    startTransition(async () => {
      const result = await setProviderKeyActiveAction(provider, !active);
      if (result.success) toast.success(active ? `${name} key turned off` : `${name} key turned on`);
      else toast.error(result.error ?? "Couldn't change the key");
    });
  }

  return (
    <div className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{name}</span>
            {!configured ? (
              <Badge variant="destructive">No key</Badge>
            ) : active ? (
              <Badge variant="secondary">Active</Badge>
            ) : (
              <Badge variant="outline">Off</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{purpose}</p>
          {configured && (
            <p className="text-xs text-muted-foreground">
              {[connection, updatedAtLabel ? `Updated ${updatedAtLabel}` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        {configured && (
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => setEditing((value) => !value)}
            >
              {editing ? "Cancel" : "Replace key"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => (active ? setConfirmingOff(true) : toggleActive())}
            >
              {active ? "Turn off" : "Turn on"}
            </Button>
          </div>
        )}
      </div>

      {editing && (
        <form
          className="space-y-2 rounded-lg border bg-muted/30 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            // Only a working key is being replaced; a first key has nothing to break.
            if (configured) setFormToSave(event.currentTarget);
            else saveKey(event.currentTarget);
          }}
        >
          {provider === "gemini" ? (
            <Textarea
              name="apiKey"
              aria-label={`${name} key`}
              placeholder="Paste a Gemini API key, or a Vertex AI service-account JSON"
              required
              autoComplete="off"
              spellCheck={false}
              rows={4}
              wrap="off"
              className="overflow-x-auto whitespace-pre font-mono text-xs"
            />
          ) : (
            <Input
              name="apiKey"
              aria-label={`${name} key`}
              type="password"
              placeholder="Paste the API key"
              required
              autoComplete="off"
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              The key is checked, then encrypted. It&apos;s never shown again.
            </p>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Checking..." : "Save key"}
            </Button>
          </div>
        </form>
      )}
      <ConfirmDialog
        open={confirmingOff}
        onOpenChange={setConfirmingOff}
        title={`Turn off the ${name} key?`}
        description={`There's no fallback. ${purpose} This stops for every project until the key is turned back on.`}
        confirmLabel="Turn off"
        destructive
        onConfirm={toggleActive}
      />
      <ConfirmDialog
        open={formToSave !== null}
        onOpenChange={(open) => {
          if (!open) setFormToSave(null);
        }}
        title={`Replace the ${name} key?`}
        description="Every project starts using the new key straight away, and the old one can't be recovered from here."
        confirmLabel="Replace key"
        destructive
        onConfirm={() => {
          if (formToSave) saveKey(formToSave);
        }}
      />
    </div>
  );
}
