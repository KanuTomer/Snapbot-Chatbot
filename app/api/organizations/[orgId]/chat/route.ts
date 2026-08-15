import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { handleOrgChat } from "@/lib/api/handlers/org-chat";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  return handleOrgChat(orgId, body, {
    source: "dashboard",
    authenticatedUserId: user.id,
  });
}
