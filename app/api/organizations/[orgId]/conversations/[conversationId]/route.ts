import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { isChatHistoryEnabled } from "@/lib/chat-history/feature-flag";
import { getConversationVisitorDetail } from "@/lib/chat-history/queries";

type RouteContext = {
  params: Promise<{ orgId: string; conversationId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, conversationId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!isChatHistoryEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const detail = await getConversationVisitorDetail(orgId, conversationId);
  if (!detail) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(detail);
}
