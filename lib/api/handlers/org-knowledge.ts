import { NextResponse } from "next/server";

import { queryKnowledgePages } from "@/lib/knowledge/query-pages";
import { createAdminClient } from "@/lib/supabase/admin";
import { knowledgeSearchSchema } from "@/lib/validations/knowledge";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export async function handleOrgKnowledge(orgId: string, request: Request) {
  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get("limit") ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(1, rawLimit), MAX_LIMIT)
    : DEFAULT_LIMIT;

  const parsed = knowledgeSearchSchema.safeParse({
    query: searchParams.get("query") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const pages = await queryKnowledgePages(
    admin,
    orgId,
    parsed.data.query || undefined
  );

  return NextResponse.json({
    pages: pages.slice(0, limit),
    total: pages.length,
    limit,
  });
}
