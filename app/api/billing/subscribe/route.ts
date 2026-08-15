import { NextResponse } from "next/server";

import { getAuthenticatedUser } from "@/lib/api/auth";
import { createSubscriptionCheckout } from "@/lib/billing/razorpay/subscriptions";

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { planSlug?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.planSlug) {
    return NextResponse.json({ error: "planSlug is required" }, { status: 400 });
  }

  try {
    const checkout = await createSubscriptionCheckout(
      user.id,
      body.planSlug,
      user.email
    );
    return NextResponse.json(checkout);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
