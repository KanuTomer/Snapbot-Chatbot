import { after, NextResponse } from "next/server";

import { getAuthenticatedUser, getOrgAccess } from "@/lib/api/auth";
import {
  assertNotInMaintenance,
  isMaintenanceError,
  maintenanceResponse,
} from "@/lib/system/maintenance";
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
  const membership = await getOrgAccess(orgId);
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

    await assertNotInMaintenance();

    if (parsed.data.importedPageId) {
      const pageId = parsed.data.importedPageId;
      after(async () => {
        await indexImportedPage(pageId);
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
    });

    return NextResponse.json({
      status: "indexing",
      scope: importJobId ? "import_job" : "organization",
      importJobId: importJobId ?? null,
    });
  } catch (error) {
    if (isMaintenanceError(error)) {
      return maintenanceResponse(error);
    }
    const message =
      error instanceof Error ? error.message : "Indexing failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
