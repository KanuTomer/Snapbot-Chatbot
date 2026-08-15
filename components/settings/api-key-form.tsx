"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import {
  listGeminiModelsForUserAction,
  removeUserApiKeyAction,
  saveUserApiKeyAction,
  saveUserChatModelAction,
} from "@/lib/actions/api-keys";
import { ClientOnly } from "@/components/auth/client-only";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GeminiModelOption } from "@/lib/gemini/list-models";
import type { ApiProvider } from "@/types";

type ApiKeyFormProps = {
  provider: ApiProvider;
  hasExisting: boolean;
  currentChatModel?: string | null;
};

function ApiKeyFormSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      <div className="h-8 animate-pulse rounded-lg bg-muted" />
      <div className="h-9 w-24 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function ApiKeyFormFields({
  provider,
  hasExisting,
  currentChatModel,
}: ApiKeyFormProps) {
  const [pending, startTransition] = useTransition();
  const [models, setModels] = useState<GeminiModelOption[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(hasExisting);
  const [selectedModel, setSelectedModel] = useState(currentChatModel ?? "");
  const [savedModel, setSavedModel] = useState(currentChatModel ?? "");

  const loadModels = useCallback(() => {
    if (!hasExisting) return;
    setLoadingModels(true);
    setModelsError(null);
    startTransition(async () => {
      const result = await listGeminiModelsForUserAction();
      setLoadingModels(false);
      if (result.success && result.data) {
        setModels(result.data);
        setModelsError(null);
      } else {
        setModels([]);
        setModelsError(
          result.success ? "Failed to load models" : (result.error ?? "Failed")
        );
      }
    });
  }, [hasExisting]);

  useEffect(() => {
    if (!hasExisting) return;

    let cancelled = false;
    void listGeminiModelsForUserAction().then(
      (result) => {
        if (cancelled) return;
        setLoadingModels(false);
        if (result.success && result.data) {
          setModels(result.data);
          setModelsError(null);
        } else {
          setModels([]);
          setModelsError(
            result.success
              ? "Failed to load models"
              : (result.error ?? "Failed")
          );
        }
      },
      () => {
        if (cancelled) return;
        setLoadingModels(false);
        setModels([]);
        setModelsError("Failed to load models");
      }
    );

    return () => {
      cancelled = true;
    };
  }, [hasExisting]);

  const modelOptions = useMemo(() => {
    const ids = new Set(models.map((model) => model.id));
    const options = [...models];
    const legacy = savedModel || selectedModel;
    if (legacy && !ids.has(legacy)) {
      options.unshift({
        id: legacy,
        displayName: `${legacy} (saved)`,
      });
    }
    return options;
  }, [models, savedModel, selectedModel]);

  const modelDirty = selectedModel !== savedModel;

  return (
    <div className="space-y-6">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const key = new FormData(form).get("apiKey") as string;
          startTransition(async () => {
            const result = await saveUserApiKeyAction(provider, key);
            if (result.success) {
              toast.success("API key saved");
              form.reset();
              loadModels();
            } else {
              toast.error(result.error ?? "Failed");
            }
          });
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="apiKey">{provider} API key</Label>
          <Input
            id="apiKey"
            name="apiKey"
            type="password"
            placeholder="Paste your API key"
            required
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {hasExisting ? "Update key" : "Save key"}
        </Button>
      </form>
      {hasExisting && (
        <Button
          variant="destructive"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await removeUserApiKeyAction(provider);
              if (result.success) toast.success("Key removed");
              else toast.error(result.error ?? "Failed");
            })
          }
        >
          Remove key
        </Button>
      )}

      {hasExisting && (
        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label htmlFor="chat-model">Preferred chat model</Label>
              <p className="text-xs text-muted-foreground">
                Used for chat and FAQ generation across your organizations
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loadingModels || pending}
              onClick={loadModels}
            >
              <RefreshCw
                className={`size-3.5 ${loadingModels ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
          {modelsError ? (
            <p className="text-xs text-destructive">{modelsError}</p>
          ) : null}
          <div className="flex gap-2">
            <select
              id="chat-model"
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              value={selectedModel}
              disabled={
                pending || loadingModels || modelOptions.length === 0
              }
              onChange={(e) => setSelectedModel(e.target.value)}
            >
              {modelOptions.length === 0 ? (
                <option value="">
                  {loadingModels ? "Loading models…" : "No models available"}
                </option>
              ) : (
                modelOptions.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.displayName} ({model.id})
                  </option>
                ))
              )}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={
                pending ||
                loadingModels ||
                !selectedModel ||
                !modelDirty ||
                Boolean(modelsError)
              }
              onClick={() =>
                startTransition(async () => {
                  const result = await saveUserChatModelAction(selectedModel);
                  if (result.success) {
                    setSavedModel(selectedModel);
                    toast.success("Chat model saved");
                  } else {
                    toast.error(result.error ?? "Failed");
                  }
                })
              }
            >
              Save
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ApiKeyForm(props: ApiKeyFormProps) {
  const resetKey = `${props.provider}:${props.hasExisting}:${
    props.currentChatModel ?? ""
  }`;

  return (
    <ClientOnly fallback={<ApiKeyFormSkeleton />}>
      <ApiKeyFormFields key={resetKey} {...props} />
    </ClientOnly>
  );
}
