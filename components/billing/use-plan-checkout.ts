"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";

type RazorpayInstance = {
  open: () => void;
  on: (
    event: string,
    handler: (response: {
      error?: { description?: string; reason?: string; code?: string };
    }) => void
  ) => void;
};
type RazorpayConstructor = new (opts: unknown) => RazorpayInstance;

type CheckoutOptions = {
  planSlug: string;
  onSuccess?: () => void;
};

export function usePlanCheckout() {
  const [loading, setLoading] = useState(false);

  const checkout = useCallback(async ({ planSlug, onSuccess }: CheckoutOptions) => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Checkout failed");
        return;
      }

      if (typeof window !== "undefined" && data.keyId) {
        const Razorpay = (window as unknown as { Razorpay: RazorpayConstructor })
          .Razorpay;
        if (Razorpay) {
          const baseOptions = {
            key: data.keyId,
            name: "SnapBot",
            description: data.planName,
            prefill: { email: data.customerEmail },
            handler: () => {
              toast.success("Payment successful! Your plan will update shortly.");
              if (onSuccess) onSuccess();
              else window.location.reload();
            },
          };

          const rzpOptions =
            data.checkoutType === "subscription" && data.subscriptionId
              ? { ...baseOptions, subscription_id: data.subscriptionId }
              : {
                  ...baseOptions,
                  amount: data.amount,
                  currency: data.currency ?? "INR",
                  order_id: data.orderId,
                };
          const rzp = new Razorpay(rzpOptions);
          rzp.on("payment.failed", function (response: { error?: { description?: string; reason?: string; code?: string } }) {
            toast.error(response?.error?.description ?? "Payment failed");
          });
          rzp.open();
        } else {
          toast.info("Add Razorpay checkout script to enable payments");
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  return { checkout, loading };
}
