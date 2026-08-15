"use client";

import { useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";

import {
  setProviderKeyActiveAction,
  updateProviderKeyAction,
} from "@/lib/actions/admin/billing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ApiProvider } from "@/types";

type ProviderKeyFormProps = {
  provider: ApiProvider;
  configured: boolean;
  active: boolean;
  updatedAtLabel?: string | null;
};

const subscribeToHydration = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function ProviderKeyForm({
  provider,
  configured,
  active,
  updatedAtLabel,
}: ProviderKeyFormProps) {
  const mounted = useSyncExternalStore(
    subscribeToHydration,
    getClientSnapshot,
    getServerSnapshot
  );
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={configured ? "default" : "secondary"}>
          {configured ? "Configured" : "Not configured"}
        </Badge>
        {configured && (
          <Badge variant={active ? "outline" : "destructive"}>
            {active ? "Active" : "Inactive"}
          </Badge>
        )}
        {updatedAtLabel && (
          <span className="text-xs text-muted-foreground">
            Updated {updatedAtLabel}
          </span>
        )}
      </div>

      {!mounted ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="h-8 rounded-lg bg-muted" />
          <div className="h-8 w-28 rounded-lg bg-muted" />
        </div>
      ) : (
        <>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const key = new FormData(form).get("apiKey") as string;
              startTransition(async () => {
                const result = await updateProviderKeyAction(provider, key);
                if (result.success) {
                  toast.success("Key saved");
                  form.reset();
                } else {
                  toast.error(result.error ?? "Failed");
                }
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor={`${provider}-key`}>
                {configured ? "Replace API key" : "New API key"}
              </Label>
              <Input
                id={`${provider}-key`}
                name="apiKey"
                type="password"
                placeholder="Paste API key"
                required
                autoComplete="off"
              />
            </div>
            <Button type="submit" size="sm" disabled={pending}>
              Save {provider} key
            </Button>
          </form>

          {configured && (
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await setProviderKeyActiveAction(
                    provider,
                    !active
                  );
                  if (result.success) {
                    toast.success(active ? "Key deactivated" : "Key activated");
                  } else {
                    toast.error(result.error ?? "Failed");
                  }
                })
              }
            >
              {active ? "Deactivate key" : "Activate key"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
