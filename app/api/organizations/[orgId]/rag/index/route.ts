import { after, NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import {
  assertUsageAllowed,
  isUsageLimitError,
  recordUsageAndCredits,
  usageLimitResponse,
} from "@/lib/billing/enforcement";
import { getBillingUserForOrg } from "@/lib/billing/usage";
import { countPagesToIndex } from "@/lib/rag/count-pages";
import {
  indexImportedPage,
  indexOrganizationContent,
} from "@/lib/rag/index-content";
import { ragIndexSchema } from "@/lib/validations/rag";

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
    body = {};
  }

  const parsed = ragIndexSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  try {
    const pageCount = await countPagesToIndex(orgId, {
      importedPageId: parsed.data.importedPageId,
      importJobId: parsed.data.importJobId,
    });

    if (pageCount === 0) {
      return NextResponse.json(
        { error: "No content available to index" },
        { status: 400 }
      );
    }

    const billingUserId = await getBillingUserForOrg(orgId);
    await assertUsageAllowed(billingUserId, "index_pages", {
      orgId,
      pageCount,
    });

    if (parsed.data.importedPageId) {
      const pageId = parsed.data.importedPageId;
      after(async () => {
        await indexImportedPage(pageId);
        await recordUsageAndCredits(billingUserId, "index_pages", {
          orgId,
          pageCount: 1,
        });
      });

      return NextResponse.json({
        status: "indexing",
        scope: "page",
        importedPageId: pageId,
      });
    }

    const importJobId = parsed.data.importJobId;
    after(async () => {
      await indexOrganizationContent(orgId, importJobId);
      await recordUsageAndCredits(billingUserId, "index_pages", {
        orgId,
        pageCount,
      });
    });

    return NextResponse.json({
      status: "indexing",
      scope: importJobId ? "import_job" : "organization",
      importJobId: importJobId ?? null,
    });
  } catch (error) {
    if (isUsageLimitError(error)) {
      return usageLimitResponse(error);
    }
    const message =
      error instanceof Error ? error.message : "Indexing failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
