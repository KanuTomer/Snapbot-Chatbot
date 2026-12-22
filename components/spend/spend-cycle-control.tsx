"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { clearSpendAction, updateSpendCycleAction } from "@/lib/actions/spend";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SpendCycleControlProps = {
  orgId: string;
  mode: "manual" | "monthly";
  day: number;
  canManage: boolean;
  canClear: boolean;
};

export function SpendCycleControl({ orgId, mode, day, canManage, canClear }: SpendCycleControlProps) {
  const router = useRouter();
  const [draftMode, setDraftMode] = useState(mode);
  const [draftDay, setDraftDay] = useState(String(day));
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [pending, startTransition] = useTransition();

  const changed = draftMode !== mode || (draftMode === "monthly" && Number(draftDay) !== day);

  function save() {
    startTransition(async () => {
      const result = await updateSpendCycleAction(orgId, draftMode, Number(draftDay));
      if (result.success) {
        toast.success("Cycle saved");
        router.refresh();
      } else {
        toast.error(result.error ?? "Couldn't save the cycle");
      }
    });
  }

  function clear() {
    startTransition(async () => {
      const result = await clearSpendAction(orgId);
      if (result.success) {
        toast.success("Spend cleared");
        router.refresh();
      } else {
        toast.error(result.error ?? "Couldn't clear spend");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-2">
        <Label htmlFor="spend-cycle-mode">Cycle</Label>
        <select
          id="spend-cycle-mode"
          className="h-9 rounded-md border bg-transparent px-3 text-sm"
          value={draftMode}
          disabled={!canManage || pending}
          onChange={(event) => setDraftMode(event.target.value as "manual" | "monthly")}
        >
          <option value="manual">Manual</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      {draftMode === "monthly" && (
        <div className="space-y-2">
          <Label htmlFor="spend-cycle-day">Starts on day</Label>
          <Input
            id="spend-cycle-day"
            type="number"
            min={1}
            max={28}
            className="w-20"
            value={draftDay}
            disabled={!canManage || pending}
            onChange={(event) => setDraftDay(event.target.value)}
          />
        </div>
      )}
      {canManage && (
        <Button type="button" size="sm" className="h-9" disabled={!changed || pending} onClick={save}>
          Save
        </Button>
      )}
      {canClear && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9"
          disabled={pending}
          onClick={() => setConfirmingClear(true)}
        >
          Clear current cycle
        </Button>
      )}
      <ConfirmDialog
        open={confirmingClear}
        onOpenChange={setConfirmingClear}
        title="Clear the current cycle?"
        description="This cycle ends now and a new one starts from zero. The old cycle moves to Past cycles, and no usage records are deleted."
        confirmLabel="Clear"
        destructive
        onConfirm={clear}
      />
    </div>
  );
}
