"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import { createOrganizationAction } from "@/lib/actions/organization";
import { useUsageLimitModal } from "@/components/billing/use-usage-limit-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateOrganizationForm() {
  const router = useRouter();
  const { modal, showLimitError } = useUsageLimitModal();

  const [state, formAction, pending] = useActionState(
    async (_prev: { error?: string } | null, formData: FormData) => {
      const result = await createOrganizationAction(formData);
      if (!result.success) {
        if (result.code) {
          showLimitError(result.error, result.code);
          return null;
        }
        return { error: result.error };
      }
      router.push(`/organizations/${result.data.id}`);
      return null;
    },
    null
  );

  return (
    <>
      {modal}
      <form action={formAction} className="space-y-4">
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="name">Organization name</Label>
        <Input
          id="name"
          name="name"
          placeholder="Acme Inc."
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating..." : "Create organization"}
      </Button>
    </form>
    </>
  );
}
