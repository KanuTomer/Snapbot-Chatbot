import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { getQualificationVisitorDetail } from "@/lib/qualification/queries";

type RouteContext = {
  params: Promise<{ orgId: string; visitorId: string }>;
};

export async function GET(_: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, visitorId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const detail = await getQualificationVisitorDetail(orgId, visitorId);
  return NextResponse.json(detail);
}
