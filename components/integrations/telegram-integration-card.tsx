"use client";

import { useState, useTransition } from "react";
import { Copy, Loader2, MessageCircle, Unlink } from "lucide-react";
import { toast } from "sonner";

import {
  createTelegramConnectTokenAction,
  disconnectTelegramAction,
  updateTelegramThresholdAction,
  type TelegramIntegrationStatus,
} from "@/lib/actions/telegram";
import type { TelegramNotifyThreshold } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";

type TelegramIntegrationCardProps = {
  orgId: string;
  status: TelegramIntegrationStatus;
};

const THRESHOLD_OPTIONS: Array<{ value: TelegramNotifyThreshold; label: string }> = [
  { value: "warm", label: "Warm and above" },
  { value: "hot", label: "Hot and above" },
  { value: "very_hot", label: "Very Hot only" },
];

export function TelegramIntegrationCard({ orgId, status }: TelegramIntegrationCardProps) {
  const [isActive, setIsActive] = useState(status.isActive);
  const [threshold, setThreshold] = useState<TelegramNotifyThreshold>(status.notifyThreshold);
  const [connectUrl, setConnectUrl] = useState(status.pendingConnectUrl);
  const [pending, startTransition] = useTransition();

  const configured = Boolean(status.botUsername);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Telegram alerts</CardTitle>
          <Badge variant={isActive ? "default" : "outline"}>
            {isActive ? "Connected" : "Not connected"}
          </Badge>
        </div>
        <CardDescription>
          Get an instant Telegram message when a visitor becomes a hot lead.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!configured ? (
          <p className="text-sm text-muted-foreground">
            The Telegram bot is not configured for this deployment. Set{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">TELEGRAM_BOT_TOKEN</code>{" "}
            and{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">TELEGRAM_BOT_USERNAME</code>{" "}
            to enable this integration.
          </p>
        ) : (
          <>
            <div className="space-y-2">
              <Label>Connection</Label>
              {isActive ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    This organization is connected to Telegram.
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await disconnectTelegramAction(orgId);
                        if (result.success) {
                          setIsActive(false);
                          setConnectUrl(null);
                          toast.success("Telegram disconnected");
                        } else {
                          toast.error(result.error ?? "Failed to disconnect");
                        }
                      })
                    }
                  >
                    <Unlink className="size-4" />
                    Disconnect
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await createTelegramConnectTokenAction(orgId);
                        if (result.success) {
                          setConnectUrl(result.data.connectUrl);
                        } else {
                          toast.error(result.error ?? "Failed to create connect link");
                        }
                      })
                    }
                  >
                    {pending && <Loader2 className="size-4 animate-spin" />}
                    <MessageCircle className="size-4" />
                    Connect Telegram
                  </Button>

                  {connectUrl && (
                    <>
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
                        <a
                          href={connectUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 truncate text-sm text-primary underline-offset-2 hover:underline"
                        >
                          {connectUrl}
                        </a>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          onClick={async () => {
                            await navigator.clipboard.writeText(connectUrl);
                            toast.success("Link copied");
                          }}
                        >
                          <Copy className="size-4" />
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Open this link in Telegram and tap Start. It expires in 15 minutes.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="notify_threshold">Notify me when a lead is</Label>
              <select
                id="notify_threshold"
                name="notify_threshold"
                value={threshold}
                disabled={pending}
                onChange={(event) => {
                  const value = event.target.value as TelegramNotifyThreshold;
                  setThreshold(value);
                  startTransition(async () => {
                    const formData = new FormData();
                    formData.set("notify_threshold", value);
                    const result = await updateTelegramThresholdAction(orgId, formData);
                    if (result.success) {
                      toast.success("Notification threshold updated");
                    } else {
                      toast.error(result.error ?? "Failed to update threshold");
                    }
                  });
                }}
                className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30"
              >
                {THRESHOLD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
