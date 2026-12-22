"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";

import {
  pauseSpendTrackingAction,
  startSpendTrackingAction,
} from "@/lib/actions/spend";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type SpendTrackingControlProps = {
  orgId: string;
  running: boolean;
  /** True once tracking has been started at least once. */
  started: boolean;
  canManage: boolean;
};

export function SpendTrackingControl({
  orgId,
  running,
  started,
  canManage,
}: SpendTrackingControlProps) {
  const router = useRouter();

  const [state, action, pending] = useActionState(async () => {
    const result = running
      ? await pauseSpendTrackingAction(orgId)
      : await startSpendTrackingAction(orgId);
    if (!result.success) return { error: result.error };
    router.refresh();
    return null;
  }, null);

  const label = running ? "Pause tracking" : started ? "Resume tracking" : "Start tracking";

  return (
    <div className="space-y-2">
      <form action={action}>
        <Button
          type="submit"
          variant={running ? "outline" : "default"}
          disabled={pending || !canManage}
        >
          {running ? <Pause /> : <Play />}
          {pending ? "Saving..." : label}
        </Button>
      </form>
      {!canManage && (
        <p className="text-xs text-muted-foreground">
          Only owners and admins can start or pause tracking.
        </p>
      )}
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
