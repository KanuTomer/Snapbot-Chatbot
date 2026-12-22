"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, Copy, MessageCircle, Palette, RefreshCw } from "lucide-react";

import { generateWidgetKey } from "@/lib/actions/widget";
import {
  buildEmbedSnippets,
  EMBED_FRAMEWORK_HINTS,
  EMBED_FRAMEWORK_LABELS,
  EMBED_FRAMEWORKS,
  type EmbedFramework,
} from "@/lib/widget/embed-snippets";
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
import { cn } from "@/lib/utils";

type WidgetEmbedCardProps = {
  orgId: string;
  /** The Site ID (stored as the organization's widget key). */
  widgetKey: string | null;
  appUrl: string;
  canManage: boolean;
  /** Rotating cuts off every installed copy, so only staff admins can. */
  canRotate?: boolean;
  /** Approved website addresses. The install code stays hidden until one is saved. */
  approvedOrigins: string[];
  /** Hide the link to the Integration page when already on it. */
  showGuideLink?: boolean;
};

export function WidgetEmbedCard({
  orgId,
  widgetKey,
  appUrl,
  canManage,
  canRotate = false,
  approvedOrigins,
  showGuideLink = true,
}: WidgetEmbedCardProps) {
  const router = useRouter();
  const [key, setKey] = useState(widgetKey);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [framework, setFramework] = useState<EmbedFramework>("html");

  const integrationHref = `/organizations/${orgId}/integration`;
  const hasDomain = approvedOrigins.length > 0;
  const snippets = key ? buildEmbedSnippets({ appUrl, orgId, siteId: key }) : null;

  async function handleGenerate() {
    if (
      key &&
      !window.confirm(
        "Rotate the Site ID? The current ID stops working at once: every website using it must be updated with the new install code."
      )
    ) {
      return;
    }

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
      setError("Failed to create a Site ID");
    } finally {
      setPending(false);
    }
  }

  async function handleCopy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageCircle className="size-5" />
          Chat widget
        </CardTitle>
        <CardDescription>
          Install the chatbot on a website with one script tag. The Site ID is public: it only
          works on the approved website addresses.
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
              Create a Site ID to install the chat widget on a website.
            </p>
            {canManage && (
              <Button onClick={handleGenerate} disabled={pending}>
                <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
                {pending ? "Creating..." : "Create Site ID"}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">Site ID</p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 max-w-full rounded-md border bg-muted px-2 py-1 text-xs break-all">{key}</code>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopy("site-id", key)}
                >
                  <Copy className="size-4" />
                  {copied === "site-id" ? "Copied!" : "Copy"}
                </Button>
              </div>
            </div>

            {!hasDomain ? (
              <Alert>
                <AlertDescription>
                  Add the website address the chat will run on before installing. The widget
                  only loads on approved addresses.{" "}
                  <Link href={integrationHref} className="font-medium underline">
                    Add a website address
                  </Link>
                </AlertDescription>
              </Alert>
            ) : (
              snippets && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Install code</p>
                  <div className="flex flex-wrap gap-1" role="tablist">
                    {EMBED_FRAMEWORKS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        role="tab"
                        aria-selected={framework === option}
                        onClick={() => setFramework(option)}
                        className={cn(
                          "rounded-md px-3 py-1 text-xs transition-colors",
                          framework === option
                            ? "bg-muted font-medium text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {EMBED_FRAMEWORK_LABELS[option]}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {EMBED_FRAMEWORK_HINTS[framework]}
                  </p>
                  <pre className="overflow-x-auto rounded-lg border bg-muted p-3 text-xs">
                    {snippets[framework]}
                  </pre>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopy("snippet", snippets[framework])}
                  >
                    <Copy className="size-4" />
                    {copied === "snippet" ? "Copied!" : "Copy install code"}
                  </Button>
                </div>
              )
            )}

            <div className="flex flex-wrap gap-2">
              {showGuideLink && (
                <Button variant="outline" size="sm" render={<Link href={integrationHref} />}>
                  <BookOpen className="size-4" />
                  Integration guide
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                render={<Link href={`/organizations/${orgId}/widget`} />}
              >
                <Palette className="size-4" />
                Widget settings
              </Button>
              {canRotate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerate}
                  disabled={pending}
                >
                  <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
                  Rotate Site ID
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
