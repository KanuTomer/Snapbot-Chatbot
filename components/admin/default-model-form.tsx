"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateSystemSettingAction } from "@/lib/actions/admin/platform";
import type { ModelOption } from "@/lib/admin/model-options";
import { ModelPicker, type ModelPrice } from "@/components/admin/model-picker";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type DefaultModelFormProps = {
  defaultModel: string;
  /** Every model the key can use; the picker shows the chat-capable ones unless asked. */
  models: ModelOption[];
  prices: ModelPrice[];
  modelsError?: string;
};

export function DefaultModelForm({ defaultModel, models, prices, modelsError }: DefaultModelFormProps) {
  const [model, setModel] = useState(defaultModel);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (modelsError) {
    return <p className="text-sm text-destructive">{modelsError}</p>;
  }

  function save() {
    startTransition(async () => {
      const result = await updateSystemSettingAction("default_ai_model", model);
      if (result.success) toast.success("Default model saved");
      else toast.error(result.error ?? "Couldn't save the model");
    });
  }

  const retires = models.find((option) => option.id === model)?.shutdownDate;

  return (
    <div className="space-y-2">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          setConfirming(true);
        }}
      >
        <ModelPicker
          value={model}
          onChange={setModel}
          models={models}
          prices={prices}
          disabled={pending}
        />
        <Button type="submit" size="sm" className="h-9" disabled={pending || model === defaultModel}>
          {pending ? "Saving..." : "Save"}
        </Button>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Change the default model?"
          description={
            prices.some((price) => price.model === model)
              ? `Every project that hasn't chosen its own model switches to ${model} from its next message. This also changes what each reply costs.`
              : `Every project that hasn't chosen its own model switches to ${model} from its next message. ${model} has no price under Model prices, so its AI spend will show as $0 until you add one.`
          }
          confirmLabel="Change model"
          onConfirm={save}
        />
      </form>
      {retires && (
        <p className="text-sm text-destructive">
          {model} is being retired on {retires}. Choose another model before then.
        </p>
      )}
    </div>
  );
}
