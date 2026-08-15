import {
  getAuthenticatedUser,
  verifyOrgMembership,
  verifyOrgMembershipAdmin,
} from "@/lib/api/auth";
import { planAllowsApiAccess } from "@/lib/billing/plan-features";
import { hashApiToken } from "@/lib/crypto/hash-token";
import { getSubscription } from "@/lib/billing/usage";
import { createAdminClient } from "@/lib/supabase/admin";

export type OrgApiCaller = {
  userId: string;
  auth: "session" | "bearer";
  scopes: string[];
  tokenId?: string;
};

function parseBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = header.slice(7).trim();
  return token.startsWith("sbt_") ? token : null;
}

async function resolveBearerCaller(
  request: Request,
  orgId: string
): Promise<OrgApiCaller | null> {
  const bearer = parseBearerToken(request);
  if (!bearer) {
    return null;
  }

  const admin = createAdminClient();
  const tokenHash = hashApiToken(bearer);

  const { data: tokenRow } = await admin
    .from("user_api_tokens")
    .select("id, user_id, scopes")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!tokenRow) {
    return null;
  }

  const sub = await getSubscription(tokenRow.user_id);
  if (!sub || !planAllowsApiAccess(sub.plan)) {
    return null;
  }

  const membership = await verifyOrgMembershipAdmin(orgId, tokenRow.user_id);
  if (!membership) {
    return null;
  }

  await admin
    .from("user_api_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", tokenRow.id);

  return {
    userId: tokenRow.user_id,
    auth: "bearer",
    scopes: tokenRow.scopes ?? ["read", "chat"],
    tokenId: tokenRow.id,
  };
}

export async function resolveOrgApiCaller(
  request: Request,
  orgId: string
): Promise<OrgApiCaller | null> {
  const bearerCaller = await resolveBearerCaller(request, orgId);
  if (bearerCaller) {
    return bearerCaller;
  }

  const sessionUser = await getAuthenticatedUser();
  if (!sessionUser) {
    return null;
  }

  const membership = await verifyOrgMembership(orgId, sessionUser.id);
  if (!membership) {
    return null;
  }

  const sub = await getSubscription(sessionUser.id);
  if (!sub || !planAllowsApiAccess(sub.plan)) {
    return null;
  }

  return {
    userId: sessionUser.id,
    auth: "session",
    scopes: ["read", "chat"],
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}
