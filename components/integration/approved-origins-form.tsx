"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";

import { updateApprovedOriginsAction } from "@/lib/actions/integration";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ApprovedOriginsFormProps = {
  orgId: string;
  approvedOrigins: string[];
  canManage: boolean;
};

export function ApprovedOriginsForm({
  orgId,
  approvedOrigins,
  canManage,
}: ApprovedOriginsFormProps) {
  const router = useRouter();
  const [origins, setOrigins] = useState(approvedOrigins);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: string[], onSaved?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await updateApprovedOriginsAction(orgId, next);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setOrigins(result.data.approvedOrigins);
      onSaved?.();
      toast.success("Website addresses saved");
      router.refresh();
    });
  }

  function add(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    save([...origins, draft], () => setDraft(""));
  }

  return (
    <div className="space-y-3">
      {origins.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No website addresses yet. The widget won&apos;t load anywhere until you add one.
        </p>
      ) : (
        <ul className="space-y-1">
          {origins.map((origin) => (
            <li
              key={origin}
              className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm"
            >
              <code className="truncate text-xs">{origin}</code>
              {canManage && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  aria-label={`Remove ${origin}`}
                  onClick={() => save(origins.filter((value) => value !== origin))}
                >
                  <X className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="https://www.client-site.com"
            aria-label="Website address"
          />
          <Button type="submit" disabled={pending || !draft.trim()}>
            <Plus className="size-4" />
            {pending ? "Saving..." : "Add"}
          </Button>
        </form>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only owners and admins can change website addresses.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Use the exact address visitors see, without a path: https://example.com and
        https://www.example.com are different. https://*.example.com covers every subdomain;
        http://localhost:3000 works for local testing.
      </p>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
