"use client";

import { useState, useTransition } from "react";
import { SearchCheck } from "lucide-react";

import { checkSiteInstallAction } from "@/lib/actions/integration";
import type { InstallCheckResult, InstallCheckStatus } from "@/lib/widget/install-check";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const STATUS: Record<InstallCheckStatus, { label: string; tone: "secondary" | "destructive" | "outline"; hint: string }> = {
  installed: {
    label: "Install code found",
    tone: "secondary",
    hint: "The page HTML has the widget with the current Site ID.",
  },
  old_site_id: {
    label: "Old Site ID",
    tone: "destructive",
    hint: "The widget is on the page but with a different Site ID. Replace it with the current install code.",
  },
  not_in_html: {
    label: "Not in page HTML",
    tone: "outline",
    hint: "Not found on the home page. Next.js and React installs add it in the browser, so check Last seen instead.",
  },
  unreachable: { label: "Couldn't reach site", tone: "outline", hint: "" },
  skipped: { label: "Not checked", tone: "outline", hint: "" },
};

export function InstallCheckPanel({ orgId }: { orgId: string }) {
  const [results, setResults] = useState<InstallCheckResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function runCheck() {
    setError(null);
    startTransition(async () => {
      const result = await checkSiteInstallAction(orgId);
      if (result.success) {
        setResults(result.data);
      } else {
        setResults(null);
        setError(result.error);
      }
    });
  }

  return (
    <div className="space-y-3">
      <Button variant="outline" size="sm" onClick={runCheck} disabled={pending}>
        <SearchCheck className="size-4" />
        {pending ? "Checking..." : "Check the sites now"}
      </Button>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {results && (
        <ul className="space-y-2">
          {results.map((result) => {
            const status = STATUS[result.status];
            return (
              <li key={result.origin} className="rounded-md border px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="text-xs">{result.origin}</code>
                  <Badge variant={status.tone}>{status.label}</Badge>
                </div>
                {(result.detail || status.hint) && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {result.detail ?? status.hint}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
