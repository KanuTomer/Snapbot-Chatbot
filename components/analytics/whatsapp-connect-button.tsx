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

  async function handleClick() {
    if (!phoneE164) return;
    setPending(true);

    try {
      await fetch(
        `/api/organizations/${orgId}/visitors/${visitorId}/lead-status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leadStatus: "whatsapp_sent" }),
        }
      );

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
    <Button
      variant="outline"
      size="xs"
      onClick={handleClick}
      disabled={pending}
    >
      <MessageCircle className="size-3.5" />
      {pending ? "Opening..." : "WhatsApp"}
    </Button>
  );
}
