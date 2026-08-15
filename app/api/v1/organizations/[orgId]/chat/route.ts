import { withOrgApiAuth } from "@/lib/api/with-org-api-auth";
import { handleOrgChat } from "@/lib/api/handlers/org-chat";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { orgId } = await context.params;

  return withOrgApiAuth(
    request,
    orgId,
    { scope: "chat", rateLimitKind: "chat" },
    async (caller) => {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }

      return handleOrgChat(orgId, body, {
        source: "api",
        authenticatedUserId: caller.userId,
      });
    }
  );
}
