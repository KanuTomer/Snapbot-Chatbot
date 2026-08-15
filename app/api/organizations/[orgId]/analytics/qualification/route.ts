import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { getQualificationAnalytics } from "@/lib/qualification/queries";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const analytics = await getQualificationAnalytics(orgId, {
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    country: url.searchParams.get("country"),
    intent: url.searchParams.get("intent"),
    sentiment: url.searchParams.get("sentiment"),
    leadCategory: url.searchParams.get("leadCategory"),
    buyingStage: url.searchParams.get("buyingStage"),
    minScore: Number(url.searchParams.get("minScore") ?? "0") || null,
  });

  return NextResponse.json(analytics);
}
