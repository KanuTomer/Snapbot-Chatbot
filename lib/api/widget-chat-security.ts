import { chatRequestIpHash, hashChatRequestIdentity } from "@/lib/api/chat-request-identity";
import {
  verifyWidgetSessionRequest,
  type WidgetSessionClaims,
} from "@/lib/api/widget-session-token";
import { requestWidgetOrigin } from "@/lib/api/widget-origin";

export class WidgetChatSecurityError extends Error {
  constructor(
    public readonly code: "origin_not_allowed" | "invalid_session",
    public readonly status: 401 | 403
  ) {
    super(code);
    this.name = "WidgetChatSecurityError";
  }
}

export type VerifiedWidgetChatContext = {
  origin: string;
  visitorId: string | null;
  sessionId: string | null;
  widgetKeyVersion: number | null;
  ipHash: string;
  sessionHash: string | null;
  stateful: boolean;
};

function suppliedIdsMatch(
  claims: WidgetSessionClaims,
  visitorId?: string,
  sessionId?: string
): boolean {
  return (
    (!visitorId || visitorId === claims.visitorId) &&
    (!sessionId || sessionId === claims.sessionId)
  );
}

/** Missing tokens deliberately downgrade to stateless, ignoring caller UUIDs. */
export function verifyWidgetChatContext(input: {
  request: Request;
  organizationId: string;
  visitorId?: string;
  sessionId?: string;
}): VerifiedWidgetChatContext {
  const origin = requestWidgetOrigin(input.request);
  if (!origin) {
    throw new WidgetChatSecurityError("origin_not_allowed", 403);
  }

  const verification = verifyWidgetSessionRequest(input.request, {
    organizationId: input.organizationId,
  });
  if (verification.status === "missing") {
    return {
      origin,
      visitorId: null,
      sessionId: null,
      widgetKeyVersion: null,
      ipHash: chatRequestIpHash(input.request),
      sessionHash: null,
      stateful: false,
    };
  }
  if (
    verification.status !== "valid" ||
    !suppliedIdsMatch(
      verification.claims,
      input.visitorId,
      input.sessionId
    )
  ) {
    throw new WidgetChatSecurityError("invalid_session", 401);
  }

  const claims = verification.claims;
  return {
    origin,
    visitorId: claims.visitorId,
    sessionId: claims.sessionId,
    widgetKeyVersion: claims.widgetKeyVersion,
    ipHash: chatRequestIpHash(input.request),
    sessionHash: hashChatRequestIdentity("session", claims.sessionId),
    stateful: true,
  };
}
