"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import {
  deleteOrganizationAction,
  updateOrganizationAction,
} from "@/lib/actions/organization";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type OrganizationSettingsFormProps = {
  orgId: string;
  name: string;
  slug: string;
  isOwner: boolean;
};

export function OrganizationSettingsForm({
  orgId,
  name,
  slug,
  isOwner,
}: OrganizationSettingsFormProps) {
  const router = useRouter();

  const [updateState, updateAction, updatePending] = useActionState(
    async (_prev: { error?: string; success?: boolean } | null, formData: FormData) => {
      const result = await updateOrganizationAction(orgId, formData);
      if (!result.success) return { error: result.error };
      return { success: true };
    },
    null
  );

  const [deleteState, deleteAction, deletePending] = useActionState(
    async () => {
      if (
        !confirm(
          "Delete this organization permanently? All imports, knowledge, FAQs, and widget settings will be removed."
        )
      ) {
        return null;
      }
      const result = await deleteOrganizationAction(orgId);
      if (!result.success) return { error: result.error };
      router.push("/organizations");
      router.refresh();
      return null;
    },
    null
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>Rename your organization</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={updateAction} className="space-y-4">
            {updateState?.error && (
              <Alert variant="destructive">
                <AlertDescription>{updateState.error}</AlertDescription>
              </Alert>
            )}
            {updateState?.success && (
              <Alert>
                <AlertDescription>Organization updated.</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="name">Organization name</Label>
              <Input id="name" name="name" defaultValue={name} required />
            </div>
            <div className="space-y-2">
              <Label>Slug</Label>
              <Input value={slug} disabled />
              <p className="text-xs text-muted-foreground">
                Updated automatically when you rename.
              </p>
            </div>
            <Button type="submit" disabled={updatePending}>
              {updatePending ? "Saving..." : "Save changes"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {isOwner && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>
              Permanently delete this organization and all its data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {deleteState?.error && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{deleteState.error}</AlertDescription>
              </Alert>
            )}
            <form action={deleteAction}>
              <Button
                type="submit"
                variant="destructive"
                disabled={deletePending}
              >
                {deletePending ? "Deleting..." : "Delete organization"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
