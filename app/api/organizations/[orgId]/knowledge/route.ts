import { NextResponse } from "next/server";

import { getAuthenticatedUser, getOrgAccess } from "@/lib/api/auth";
import { handleOrgKnowledge } from "@/lib/api/handlers/org-knowledge";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await getOrgAccess(orgId);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return handleOrgKnowledge(orgId, request);
}
