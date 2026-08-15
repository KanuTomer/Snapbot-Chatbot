"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import {
  cancelInviteAction,
  removeMemberAction,
  updateMemberRoleAction,
} from "@/lib/actions/team";
import { Button } from "@/components/ui/button";
import type { OrganizationRole } from "@/types";

type TeamMemberRowProps = {
  orgId: string;
  memberId: string;
  fullName: string | null;
  userId: string;
  role: OrganizationRole;
  isOwner: boolean;
  currentUserId: string;
};

export function TeamMemberRow({
  orgId,
  memberId,
  fullName,
  role,
  isOwner,
  currentUserId,
  userId,
}: TeamMemberRowProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleRemove() {
    if (!confirm("Remove this member from the organization?")) return;
    startTransition(async () => {
      await removeMemberAction(orgId, memberId);
      router.refresh();
    });
  }

  function handleRoleChange(nextRole: string) {
    const formData = new FormData();
    formData.set("role", nextRole);
    startTransition(async () => {
      await updateMemberRoleAction(orgId, memberId, formData);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
      <div>
        <p className="font-medium">{fullName ?? "Unnamed user"}</p>
        <p className="text-xs text-muted-foreground capitalize">{role}</p>
      </div>
      <div className="flex items-center gap-2">
        {isOwner && role !== "owner" && userId !== currentUserId && (
          <>
            <select
              className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground dark:bg-input/30"
              value={role}
              disabled={pending}
              onChange={(e) => handleRoleChange(e.target.value)}
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={pending}
              onClick={handleRemove}
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

type PendingInviteRowProps = {
  orgId: string;
  inviteId: string;
  email: string;
  role: OrganizationRole;
};

export function PendingInviteRow({
  orgId,
  inviteId,
  email,
  role,
}: PendingInviteRowProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleCancel() {
    startTransition(async () => {
      await cancelInviteAction(orgId, inviteId);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-3">
      <div>
        <p className="font-medium">{email}</p>
        <p className="text-xs text-muted-foreground capitalize">
          Pending {role} invite
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={handleCancel}
      >
        Cancel
      </Button>
    </div>
  );
}
