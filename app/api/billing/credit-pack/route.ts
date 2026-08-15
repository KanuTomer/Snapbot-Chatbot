import { NextResponse } from "next/server";

import { getAuthenticatedUser } from "@/lib/api/auth";
import { createCreditPackOrder } from "@/lib/billing/razorpay/subscriptions";

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { packSlug?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.packSlug) {
    return NextResponse.json({ error: "packSlug is required" }, { status: 400 });
  }

  try {
    const order = await createCreditPackOrder(user.id, body.packSlug);
    return NextResponse.json(order);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Order failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
