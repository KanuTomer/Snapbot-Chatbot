import { withOrgApiAuth } from "@/lib/api/with-org-api-auth";
import { handleImportJob } from "@/lib/api/handlers/import-job";

type RouteContext = {
  params: Promise<{ orgId: string; jobId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { orgId, jobId } = await context.params;

  return withOrgApiAuth(
    request,
    orgId,
    { scope: "read", rateLimitKind: "read" },
    async () => handleImportJob(orgId, jobId)
  );
}
