import { createAdminClient } from "@/lib/supabase/admin";

import { CREDIT_PACKS } from "../constants";
import { addBillingInterval } from "../period";
import { addCredits } from "../usage";
import { getRazorpayClient, isRazorpayConfigured } from "./client";

const GRACE_DAYS = 3;

function graceEndsAt(): string {
  const date = new Date();
  date.setDate(date.getDate() + GRACE_DAYS);
  return date.toISOString();
}

export async function fetchOrderNotes(
  orderId: string
): Promise<Record<string, string>> {
  const razorpay = getRazorpayClient();
  const order = await razorpay.orders.fetch(orderId);
  const notes = order.notes;
  if (!notes || typeof notes !== "object") return {};
  return notes as Record<string, string>;
}

export async function createSubscriptionCheckout(
  userId: string,
  planSlug: string,
  customerEmail: string
) {
  if (!isRazorpayConfigured()) {
    throw new Error("Payment provider not configured");
  }

  const admin = createAdminClient();
  const { data: plan } = await admin
    .from("plans")
    .select("*")
    .eq("slug", planSlug)
    .eq("active", true)
    .maybeSingle();

  if (!plan || plan.price_inr <= 0) {
    throw new Error("Invalid plan for checkout");
  }

  const razorpay = getRazorpayClient();
  const subscriptionCheckoutEnabled =
    process.env.RAZORPAY_SUBSCRIPTION_CHECKOUT === "true";

  if (plan.razorpay_plan_id && subscriptionCheckoutEnabled) {
    const subscription = await razorpay.subscriptions.create({
      plan_id: plan.razorpay_plan_id,
      total_count: 120,
      customer_notify: 1,
      notes: {
        user_id: userId,
        plan_slug: planSlug,
        type: "subscription",
      },
    });

    const result = {
      subscriptionId: subscription.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      planName: plan.name,
      planSlug,
      amount: plan.price_inr,
      currency: "INR",
      customerEmail,
      checkoutType: "subscription" as const,
    };
    return result;
  }

  const order = await razorpay.orders.create({
    amount: plan.price_inr,
    currency: "INR",
    receipt: `plan_${planSlug}_${Date.now()}`,
    notes: {
      user_id: userId,
      plan_slug: planSlug,
      type: "subscription",
    },
  });

  const result = {
    orderId: order.id,
    keyId: process.env.RAZORPAY_KEY_ID,
    planName: plan.name,
    planSlug,
    amount: plan.price_inr,
    currency: "INR",
    customerEmail,
    checkoutType: "order" as const,
  };
  return result;
}

export async function activatePlanForUser(
  userId: string,
  planSlug: string,
  options: { razorpaySubscriptionId?: string } = {}
) {
  const admin = createAdminClient();
  const { data: plan } = await admin
    .from("plans")
    .select("id, credits_monthly, billing_interval, razorpay_plan_id")
    .eq("slug", planSlug)
    .maybeSingle();

  if (!plan) return;

  const now = new Date();
  const expiresAt = addBillingInterval(now, plan.billing_interval ?? "month");

  const { data: existingSub } = await admin
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const payload = {
    plan_id: plan.id,
    status: "active" as const,
    starts_at: now.toISOString(),
    billing_period_start: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    trial_ends_at: null,
    grace_ends_at: null,
    auto_renew: Boolean(options.razorpaySubscriptionId),
    credits_remaining: plan.credits_monthly,
    razorpay_plan_id: plan.razorpay_plan_id ?? null,
    ...(options.razorpaySubscriptionId
      ? { razorpay_subscription_id: options.razorpaySubscriptionId }
      : {}),
  };

  if (existingSub) {
    await admin.from("subscriptions").update(payload).eq("id", existingSub.id);
  } else {
    await admin.from("subscriptions").insert({ user_id: userId, ...payload });
  }
}

export async function extendSubscriptionPeriod(
  userId: string,
  planCreditsMonthly: number,
  billingInterval: string = "month"
) {
  const admin = createAdminClient();
  const now = new Date();
  const expiresAt = addBillingInterval(now, billingInterval);

  await admin
    .from("subscriptions")
    .update({
      status: "active",
      billing_period_start: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      grace_ends_at: null,
      credits_remaining: planCreditsMonthly,
    })
    .eq("user_id", userId);
}

export async function createCreditPackOrder(userId: string, packSlug: string) {
  if (!isRazorpayConfigured()) {
    throw new Error("Payment provider not configured");
  }

  const pack = CREDIT_PACKS.find((p) => p.slug === packSlug);
  if (!pack) throw new Error("Invalid credit pack");

  const razorpay = getRazorpayClient();
  const order = await razorpay.orders.create({
    amount: pack.priceInr,
    currency: "INR",
    notes: {
      user_id: userId,
      pack_slug: packSlug,
      credits: String(pack.credits),
      type: "credit_pack",
    },
  });

  return {
    orderId: order.id,
    amount: pack.priceInr,
    credits: pack.credits,
    keyId: process.env.RAZORPAY_KEY_ID,
    currency: "INR",
  };
}

export async function handleSubscriptionActivated(
  razorpaySubId: string,
  userId: string,
  planSlug: string
) {
  const admin = createAdminClient();
  await admin
    .from("subscriptions")
    .update({ razorpay_subscription_id: razorpaySubId })
    .eq("user_id", userId);

  await activatePlanForUser(userId, planSlug, {
    razorpaySubscriptionId: razorpaySubId,
  });
}

export async function handleSubscriptionCharged(
  razorpaySubId: string,
  paymentId: string,
  amount: number
) {
  const admin = createAdminClient();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("*, plan:plans(*)")
    .eq("razorpay_subscription_id", razorpaySubId)
    .maybeSingle();

  if (!sub) return;

  const plan = Array.isArray(sub.plan) ? sub.plan[0] : sub.plan;
  if (!plan) return;

  await extendSubscriptionPeriod(
    sub.user_id,
    plan.credits_monthly,
    plan.billing_interval ?? "month"
  );

  await recordPayment(sub.user_id, paymentId, amount, {
    type: "subscription_renewal",
    plan_slug: plan.slug,
  });
}

export async function handleSubscriptionCancelled(razorpaySubId: string) {
  const admin = createAdminClient();
  await admin
    .from("subscriptions")
    .update({ auto_renew: false, status: "cancelled" })
    .eq("razorpay_subscription_id", razorpaySubId);
}

export async function handleSubscriptionHalted(razorpaySubId: string) {
  await handleSubscriptionCancelled(razorpaySubId);
}

export async function handleSubscriptionPending(razorpaySubId: string) {
  const admin = createAdminClient();
  await admin
    .from("subscriptions")
    .update({ status: "past_due", grace_ends_at: graceEndsAt() })
    .eq("razorpay_subscription_id", razorpaySubId);
}

export async function handlePaymentCaptured(payload: {
  paymentId: string;
  orderId?: string;
  amount: number;
  userId?: string;
  notes?: Record<string, string>;
}) {
  const notes = payload.notes ?? {};
  const userId = payload.userId ?? notes.user_id;
  if (!userId) return;

  await recordPayment(userId, payload.paymentId, payload.amount, notes, payload.orderId);

  if (notes.type === "subscription" && notes.plan_slug) {
    await activatePlanForUser(userId, notes.plan_slug);
  }

  const credits = notes.credits ? Number(notes.credits) : 0;
  if (credits > 0) {
    await addCredits(userId, credits, `credit_pack:${notes.pack_slug ?? "pack"}`);
  }
}

async function recordPayment(
  userId: string,
  paymentId: string,
  amount: number,
  notes: Record<string, string>,
  orderId?: string
) {
  const admin = createAdminClient();

  const { data: invoice } = await admin
    .from("invoices")
    .insert({
      user_id: userId,
      razorpay_payment_id: paymentId,
      amount_inr: amount,
      status: "captured",
      description: notes.pack_slug
        ? `Credit pack ${notes.pack_slug}`
        : notes.plan_slug
          ? `Plan ${notes.plan_slug}`
          : notes.type === "subscription_renewal"
            ? `Renewal ${notes.plan_slug ?? ""}`
            : "Payment",
    })
    .select("id")
    .single();

  await admin.from("payments").insert({
    user_id: userId,
    invoice_id: invoice?.id ?? null,
    razorpay_payment_id: paymentId,
    razorpay_order_id: orderId ?? null,
    amount_inr: amount,
    status: "captured",
    metadata: notes,
  });
}

export async function handlePaymentFailed(userId: string) {
  const admin = createAdminClient();
  await admin
    .from("subscriptions")
    .update({ status: "past_due", grace_ends_at: graceEndsAt() })
    .eq("user_id", userId);
}

export async function cancelSubscriptionById(
  subscriptionId: string
): Promise<void> {
  const admin = createAdminClient();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("razorpay_subscription_id")
    .eq("id", subscriptionId)
    .maybeSingle();

  if (sub?.razorpay_subscription_id && isRazorpayConfigured()) {
    const razorpay = getRazorpayClient();
    try {
      await razorpay.subscriptions.cancel(sub.razorpay_subscription_id, true);
    } catch {
      // Subscription may already be cancelled at Razorpay
    }
  }

  await admin
    .from("subscriptions")
    .update({
      status: "cancelled",
      auto_renew: false,
    })
    .eq("id", subscriptionId);
}

export async function setAutoRenewForUser(
  userId: string,
  enabled: boolean
): Promise<void> {
  const admin = createAdminClient();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("razorpay_subscription_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!sub?.razorpay_subscription_id) {
    await admin
      .from("subscriptions")
      .update({ auto_renew: enabled })
      .eq("user_id", userId);
    return;
  }

  const razorpay = getRazorpayClient();

  if (enabled) {
    await razorpay.subscriptions.resume(sub.razorpay_subscription_id);
    await admin
      .from("subscriptions")
      .update({ auto_renew: true, status: "active" })
      .eq("user_id", userId);
  } else {
    await razorpay.subscriptions.cancel(sub.razorpay_subscription_id, true);
    await admin
      .from("subscriptions")
      .update({ auto_renew: false })
      .eq("user_id", userId);
  }
}

export async function syncRazorpayPlanForSlug(planSlug: string): Promise<string> {
  if (!isRazorpayConfigured()) {
    throw new Error("Razorpay not configured");
  }

  const admin = createAdminClient();
  const { data: plan } = await admin
    .from("plans")
    .select("*")
    .eq("slug", planSlug)
    .maybeSingle();

  if (!plan || plan.price_inr <= 0) {
    throw new Error("Invalid plan");
  }

  if (plan.razorpay_plan_id) {
    return plan.razorpay_plan_id;
  }

  const razorpay = getRazorpayClient();
  const interval = plan.billing_interval === "year" ? "yearly" : "monthly";
  const period = plan.billing_interval === "year" ? 1 : 1;

  const rzPlan = await razorpay.plans.create({
    period: interval,
    interval: period,
    item: {
      name: plan.name,
      amount: plan.price_inr,
      currency: "INR",
      description: `SnapBot ${plan.name}`,
    },
  });

  await admin
    .from("plans")
    .update({ razorpay_plan_id: rzPlan.id })
    .eq("id", plan.id);

  return rzPlan.id;
}

export async function syncAllRazorpayPlans(): Promise<
  { slug: string; razorpayPlanId: string }[]
> {
  const admin = createAdminClient();
  const { data: plans } = await admin
    .from("plans")
    .select("slug")
    .eq("active", true)
    .gt("price_inr", 0);

  const results: { slug: string; razorpayPlanId: string }[] = [];
  for (const plan of plans ?? []) {
    const id = await syncRazorpayPlanForSlug(plan.slug);
    results.push({ slug: plan.slug, razorpayPlanId: id });
  }
  return results;
}
