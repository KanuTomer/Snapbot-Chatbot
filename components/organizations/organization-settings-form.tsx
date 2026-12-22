"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import {
  deleteOrganizationAction,
  setOrganizationAnalyticsAction,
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
  analyticsEnabled: boolean;
  /** An optional alerts section, placed before the danger zone. */
  alerts?: React.ReactNode;
};

export function OrganizationSettingsForm({
  orgId,
  name,
  slug,
  isOwner,
  analyticsEnabled,
  alerts,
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

  const [analyticsState, analyticsAction, analyticsPending] = useActionState(
    async () => {
      const result = await setOrganizationAnalyticsAction(orgId, !analyticsEnabled);
      if (!result.success) return { error: result.error };
      router.refresh();
      return null;
    },
    null
  );

  const [deleteState, deleteAction, deletePending] = useActionState(
    async () => {
      if (
        !confirm(
          "Delete this project permanently? All imports, knowledge, FAQs, and widget settings will be removed."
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
          <CardDescription>Rename this project</CardDescription>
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
                <AlertDescription>Project updated.</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="name">Project name</Label>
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

      <Card>
        <CardHeader>
          <CardTitle>Analytics &amp; lead processing</CardTitle>
          <CardDescription>
            {analyticsEnabled
              ? "On: conversations are saved, leads are analysed with AI, visits and locations are tracked, and the assistant asks for contact details."
              : "Off: the chatbot only answers questions. Nothing is saved for analytics, no AI lead analysis runs, and the assistant never asks for contact details."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {analyticsState?.error && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{analyticsState.error}</AlertDescription>
            </Alert>
          )}
          <form action={analyticsAction} className="flex items-center gap-3">
            <Button
              type="submit"
              variant={analyticsEnabled ? "outline" : "default"}
              disabled={analyticsPending || !isOwner}
            >
              {analyticsPending
                ? "Saving..."
                : analyticsEnabled
                  ? "Turn analytics off"
                  : "Turn analytics on"}
            </Button>
            <span className="text-sm text-muted-foreground">
              Currently {analyticsEnabled ? "on" : "off"}. Data already saved is kept.
              {!isOwner && " Only SnapBot admins can change this."}
            </span>
          </form>
        </CardContent>
      </Card>

      {alerts}

      {isOwner && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>
              Permanently delete this project and all its data.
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
                {deletePending ? "Deleting..." : "Delete project"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
