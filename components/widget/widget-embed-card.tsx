"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, MessageCircle, Palette, RefreshCw } from "lucide-react";

import { generateWidgetKey } from "@/lib/actions/widget";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type WidgetEmbedCardProps = {
  orgId: string;
  widgetKey: string | null;
  appUrl: string;
  canManage: boolean;
};

export function WidgetEmbedCard({
  orgId,
  widgetKey,
  appUrl,
  canManage,
}: WidgetEmbedCardProps) {
  const router = useRouter();
  const [key, setKey] = useState(widgetKey);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  const embedScript = key
    ? "<" +
      `script src="${appUrl}/widget.js" data-org-id="${orgId}" data-widget-key="${key}"><` +
      "/script>"
    : "";

  async function handleGenerate() {
    setError(null);
    setPending(true);

    try {
      const result = await generateWidgetKey(orgId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setKey(result.data.widgetKey);
      router.refresh();
    } catch {
      setError("Failed to generate widget key");
    } finally {
      setPending(false);
    }
  }

  async function handleCopy() {
    if (!embedScript) return;
    await navigator.clipboard.writeText(embedScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageCircle className="size-5" />
          Chat widget
        </CardTitle>
        <CardDescription>
          Embed the chatbot on any website with a single script tag
        </CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="space-y-4 pt-6">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!key ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Generate a widget key to enable embedding on external sites.
            </p>
            {canManage && (
              <Button onClick={handleGenerate} disabled={pending}>
                <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
                {pending ? "Generating..." : "Generate widget key"}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-medium">Embed code</p>
            <pre className="overflow-x-auto rounded-lg border bg-muted p-3 text-xs">
              {embedScript}
            </pre>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={handleCopy}>
                <Copy className="size-4" />
                {copied ? "Copied!" : "Copy embed code"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                render={<Link href={`/organizations/${orgId}/widget`} />}
              >
                <Palette className="size-4" />
                Widget settings
              </Button>
              {canManage && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerate}
                  disabled={pending}
                >
                  <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
                  Regenerate key
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
