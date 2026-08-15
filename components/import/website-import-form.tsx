"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";

import { useUsageLimitModal } from "@/components/billing/use-usage-limit-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type WebsiteImportFormProps = {
  orgId: string;
};

export function WebsiteImportForm({ orgId }: WebsiteImportFormProps) {
  const router = useRouter();
  const { modal, handleApiResponse } = useUsageLimitModal();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const response = await fetch(`/api/organizations/${orgId}/imports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      if (await handleApiResponse(response)) {
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to start import");
        return;
      }

      setUrl("");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {modal}
      <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="url">Website URL</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Globe className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="url"
              name="url"
              type="text"
              placeholder="https://example.com"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              className="pl-9"
              required
            />
          </div>
          <Button type="submit" disabled={pending} className="sm:w-auto">
            {pending ? "Starting..." : "Import website"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          We&apos;ll crawl up to 10 pages and save their title, URL, and
          markdown content.
        </p>
      </div>
    </form>
    </>
  );
}
