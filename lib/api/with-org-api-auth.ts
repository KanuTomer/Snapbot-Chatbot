import { NextResponse } from "next/server";

import {
  getClientIp,
  resolveOrgApiCaller,
  type OrgApiCaller,
} from "@/lib/api/programmatic-auth";
import {
  checkAuthFailRateLimit,
  checkOrgChatRateLimit,
  checkTokenRateLimit,
  rateLimitResponse,
} from "@/lib/api/rate-limit";
import {
  assertApiScope,
  isApiScopeError,
  type ApiScope,
} from "@/lib/api/scopes";
import { isUserSuspended } from "@/lib/billing/usage";

export type OrgApiAuthOptions = {
  scope: ApiScope;
  rateLimitKind: "chat" | "read";
};

export async function withOrgApiAuth(
  request: Request,
  orgId: string,
  options: OrgApiAuthOptions,
  handler: (caller: OrgApiCaller) => Promise<Response>
): Promise<Response> {
  const caller = await resolveOrgApiCaller(request, orgId);

  if (!caller) {
    const ip = getClientIp(request);
    const failLimit = await checkAuthFailRateLimit(ip);
    if (!failLimit.allowed) {
      return rateLimitResponse(failLimit.retryAfterSeconds);
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserSuspended(caller.userId)) {
    return NextResponse.json(
      {
        error: "forbidden",
        code: "SUSPENDED",
        message: "Your account has been suspended. Contact support.",
      },
      { status: 403 }
    );
  }

  try {
    assertApiScope(caller, options.scope);
  } catch (error) {
    if (isApiScopeError(error)) {
      return NextResponse.json(error.toJSON(), { status: error.status });
    }
    throw error;
  }

  if (caller.tokenId) {
    const tokenLimit = await checkTokenRateLimit(
      caller.tokenId,
      options.rateLimitKind
    );
    if (!tokenLimit.allowed) {
      return rateLimitResponse(tokenLimit.retryAfterSeconds);
    }
  }

  if (options.rateLimitKind === "chat") {
    const orgLimit = await checkOrgChatRateLimit(orgId);
    if (!orgLimit.allowed) {
      return rateLimitResponse(orgLimit.retryAfterSeconds);
    }
  }

  return handler(caller);
}
