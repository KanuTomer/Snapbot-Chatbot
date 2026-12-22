import { NextResponse } from "next/server";

import { getAuthenticatedUser, getOrgAccess } from "@/lib/api/auth";
import { handleImportJob } from "@/lib/api/handlers/import-job";

type RouteContext = {
  params: Promise<{ orgId: string; jobId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, jobId } = await context.params;
  const membership = await getOrgAccess(orgId);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return handleImportJob(orgId, jobId);
}
