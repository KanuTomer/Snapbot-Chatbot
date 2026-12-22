"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import { createOrganizationAction } from "@/lib/actions/organization";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateOrganizationForm() {
  const router = useRouter();

  const [state, formAction, pending] = useActionState(
    async (_prev: { error?: string } | null, formData: FormData) => {
      const result = await createOrganizationAction(formData);
      if (!result.success) {
        return { error: result.error };
      }
      router.push(`/organizations/${result.data.id}`);
      return null;
    },
    null
  );

  return (
    <>
      <form action={formAction} className="space-y-4">
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="name">Project name</Label>
        <Input
          id="name"
          name="name"
          placeholder="Acme Inc."
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating..." : "Create project"}
      </Button>
    </form>
    </>
  );
}
