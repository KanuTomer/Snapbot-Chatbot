"use client";

import { useState, useTransition } from "react";
import { Copy, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  createApiTokenAction,
  revokeApiTokenAction,
  type ApiTokenListItem,
} from "@/lib/actions/api-tokens";
import { ClientOnly } from "@/components/auth/client-only";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ApiTokenFormProps = {
  tokens: ApiTokenListItem[];
};

function ApiTokenFormSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      <div className="h-8 animate-pulse rounded-lg bg-muted" />
      <div className="h-9 w-24 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function ApiTokenFormFields({ tokens: initialTokens }: ApiTokenFormProps) {
  const [tokens, setTokens] = useState(initialTokens);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-6">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const formData = new FormData(form);
          startTransition(async () => {
            const result = await createApiTokenAction(formData);
            if (result.success) {
              setNewToken(result.data.token);
              form.reset();
              setTokens((prev) => [
                {
                  id: result.data.tokenId,
                  name: String(formData.get("name") ?? ""),
                  tokenPrefix: result.data.token.slice(0, 12),
                  scopes: ["read", "chat"],
                  lastUsedAt: null,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              toast.success("API token created");
            } else {
              toast.error(result.error ?? "Failed");
            }
          });
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="tokenName">Token name</Label>
          <Input
            id="tokenName"
            name="name"
            placeholder="e.g. Zapier integration"
            required
            maxLength={60}
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Create token
        </Button>
      </form>

      {newToken && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
          <p className="text-sm font-medium">Copy your token now</p>
          <p className="text-xs text-muted-foreground">
            This secret is shown only once. Store it securely.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded bg-muted px-2 py-1 text-xs">
              {newToken}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(newToken);
                toast.success("Copied to clipboard");
              }}
            >
              <Copy className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {tokens.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Active tokens</p>
          <ul className="divide-y rounded-lg border">
            {tokens.map((token) => (
              <li
                key={token.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{token.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {token.tokenPrefix}… · Scopes: {token.scopes.join(", ")}
                    {token.lastUsedAt
                      ? ` · Last used ${new Date(token.lastUsedAt).toLocaleDateString()}`
                      : " · Never used"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await revokeApiTokenAction(token.id);
                      if (result.success) {
                        setTokens((prev) => prev.filter((t) => t.id !== token.id));
                        toast.success("Token revoked");
                      } else {
                        toast.error(result.error ?? "Failed");
                      }
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ApiTokenForm(props: ApiTokenFormProps) {
  return (
    <ClientOnly fallback={<ApiTokenFormSkeleton />}>
      <ApiTokenFormFields {...props} />
    </ClientOnly>
  );
}
