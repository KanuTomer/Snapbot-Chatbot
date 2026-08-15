"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { formatInr } from "@/lib/billing/display";
import { usePlanCheckout } from "@/components/billing/use-plan-checkout";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type UpgradeModalProps = {
  open: boolean;
  onClose: () => void;
  message?: string;
  code?: string;
};

export function UpgradeModal({ open, onClose, message, code }: UpgradeModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Upgrade required</CardTitle>
          <CardDescription>
            {message ?? "You have reached a plan limit."}
            {code && (
              <span className="mt-1 block text-xs">Limit: {code}</span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button render={<Link href="/billing" />} nativeButton={false} className="flex-1">
            View plans
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

type PlanCardProps = {
  slug: string;
  name: string;
  priceInr: number;
  features: string[];
  current?: boolean;
};

export function PlanCard({ slug, name, priceInr, features, current }: PlanCardProps) {
  const { checkout, loading } = usePlanCheckout();

  return (
    <Card className={current ? "border-primary" : undefined}>
      <CardHeader>
        <CardTitle className="text-lg">{name}</CardTitle>
        <CardDescription>
          {priceInr === 0 ? "Free" : `${formatInr(priceInr)}/mo`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-1 text-sm text-muted-foreground">
          {features.map((f) => (
            <li key={f}>• {f}</li>
          ))}
        </ul>
        {current ? (
          <Button disabled className="w-full">Current plan</Button>
        ) : priceInr > 0 ? (
          <Button
            className="w-full"
            disabled={loading}
            onClick={() => checkout({ planSlug: slug })}
          >
            {loading ? "Loading…" : "Upgrade"}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

type CreditPackButtonProps = {
  packSlug: string;
  label: string;
};

export function CreditPackButton({ packSlug, label }: CreditPackButtonProps) {
  const [loading, setLoading] = useState(false);

  async function buy() {
    setLoading(true);
    try {
      const res = await fetch("/api/billing/credit-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed");
        return;
      }

      const Razorpay = (window as unknown as { Razorpay: new (opts: unknown) => { open: () => void } }).Razorpay;
      if (Razorpay && data.orderId && data.keyId) {
        const rzp = new Razorpay({
          key: data.keyId,
          amount: data.amount,
          currency: "INR",
          order_id: data.orderId,
          name: "SnapBot",
          description: `${data.credits} credits`,
          handler: () => {
            toast.success("Credits will be added after payment confirmation.");
            window.location.reload();
          },
        });
        rzp.open();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" disabled={loading} onClick={buy}>
      {loading ? "…" : label}
    </Button>
  );
}
