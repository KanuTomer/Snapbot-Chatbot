import { withOrgApiAuth } from "@/lib/api/with-org-api-auth";
import { handleOrgKnowledge } from "@/lib/api/handlers/org-knowledge";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { orgId } = await context.params;

  return withOrgApiAuth(
    request,
    orgId,
    { scope: "read", rateLimitKind: "read" },
    async () => handleOrgKnowledge(orgId, request)
  );
}
