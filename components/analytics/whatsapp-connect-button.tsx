"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";

type WhatsAppConnectButtonProps = {
  orgId: string;
  visitorId: string;
  phoneE164: string | null;
  visitorName?: string | null;
};

function buildGreeting(visitorName?: string | null): string {
  const name = visitorName?.trim();
  return `Hi${name ? ` ${name}` : ""}, thanks for reaching out! How can we help?`;
}

export function WhatsAppConnectButton({
  orgId,
  visitorId,
  phoneE164,
  visitorName,
}: WhatsAppConnectButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    if (!phoneE164) return;
    setPending(true);
    setError(null);

    try {
      // Opening WhatsApp only starts a chat, so the lead is marked
      // "initiated". If that can't be recorded, don't open it either.
      const response = await fetch(
        `/api/organizations/${orgId}/visitors/${visitorId}/lead-status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leadStatus: "whatsapp_initiated" }),
        }
      ).catch(() => null);

      if (!response?.ok) {
        const body = (await response?.json().catch(() => null)) as
          | { error?: string }
          | null;
        setError(body?.error ?? "Couldn't update the lead. Try again.");
        return;
      }

      const text = encodeURIComponent(buildGreeting(visitorName));
      const phone = phoneE164.replace(/^\+/, "");
      window.open(
        `https://wa.me/${phone}?text=${text}`,
        "_blank",
        "noopener,noreferrer"
      );
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  if (!phoneE164) {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Button variant="outline" size="xs" disabled>
          <MessageCircle className="size-3.5" />
          WhatsApp
        </Button>
        <span title="This visitor has no valid phone number">
          Invalid phone
        </span>
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1 text-xs">
      <Button
        variant="outline"
        size="xs"
        onClick={handleClick}
        disabled={pending}
      >
        <MessageCircle className="size-3.5" />
        {pending ? "Opening..." : "WhatsApp"}
      </Button>
      {error && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
