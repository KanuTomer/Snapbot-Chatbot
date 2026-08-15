import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  fetchOrderNotes,
  handlePaymentCaptured,
  handlePaymentFailed,
  handleSubscriptionActivated,
  handleSubscriptionCancelled,
  handleSubscriptionCharged,
  handleSubscriptionHalted,
  handleSubscriptionPending,
} from "@/lib/billing/razorpay/subscriptions";

function verifySignature(body: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;

  const expected = createHmac("sha256", secret).update(body).digest("hex");
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

async function markEventProcessed(
  eventId: string,
  eventType: string
): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin.from("webhook_events").insert({
    id: eventId,
    event_type: eventType,
  });

  if (error?.code === "23505") return false;
  if (error) throw error;
  return true;
}

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";

  if (!verifySignature(body, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: {
    event: string;
    payload: {
      subscription?: {
        entity: {
          id: string;
          notes?: Record<string, string>;
        };
      };
      payment?: {
        entity: {
          id: string;
          order_id?: string;
          amount: number;
          status: string;
          notes?: Record<string, string>;
        };
      };
    };
  };

  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventId =
    request.headers.get("x-razorpay-event-id") ??
    `${event.event}:${Date.now()}`;

  const isNew = await markEventProcessed(eventId, event.event);
  if (!isNew) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const admin = createAdminClient();

  switch (event.event) {
    case "subscription.activated": {
      const sub = event.payload.subscription?.entity;
      if (sub) {
        await handleSubscriptionActivated(
          sub.id,
          sub.notes?.user_id ?? "",
          sub.notes?.plan_slug ?? ""
        );
      }
      break;
    }
    case "subscription.charged": {
      const sub = event.payload.subscription?.entity;
      const payment = event.payload.payment?.entity;
      if (sub && payment) {
        await handleSubscriptionCharged(sub.id, payment.id, payment.amount);
      }
      break;
    }
    case "subscription.pending": {
      const sub = event.payload.subscription?.entity;
      if (sub) await handleSubscriptionPending(sub.id);
      break;
    }
    case "subscription.halted":
    case "subscription.cancelled": {
      const sub = event.payload.subscription?.entity;
      if (sub) {
        if (event.event === "subscription.halted") {
          await handleSubscriptionHalted(sub.id);
        } else {
          await handleSubscriptionCancelled(sub.id);
        }
      }
      break;
    }
    case "subscription.completed": {
      const sub = event.payload.subscription?.entity;
      if (sub) {
        await admin
          .from("subscriptions")
          .update({ status: "expired", auto_renew: false })
          .eq("razorpay_subscription_id", sub.id);
      }
      break;
    }
    case "payment.captured": {
      const payment = event.payload.payment?.entity;
      if (payment) {
        let notes = payment.notes ?? {};
        if (!notes.user_id && payment.order_id) {
          notes = { ...notes, ...(await fetchOrderNotes(payment.order_id)) };
        }
        await handlePaymentCaptured({
          paymentId: payment.id,
          orderId: payment.order_id,
          amount: payment.amount,
          userId: notes.user_id,
          notes,
        });
      }
      break;
    }
    case "payment.failed": {
      const payment = event.payload.payment?.entity;
      if (payment) {
        let userId = payment.notes?.user_id;
        if (!userId && payment.order_id) {
          const notes = await fetchOrderNotes(payment.order_id);
          userId = notes.user_id;
        }
        if (userId) await handlePaymentFailed(userId);
      }
      break;
    }
  }

  return NextResponse.json({ ok: true });
}
