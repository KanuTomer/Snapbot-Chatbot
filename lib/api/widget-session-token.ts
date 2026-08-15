import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

import { normalizeWidgetOrigin } from "@/lib/api/widget-origin";

const TOKEN_PREFIX = "wst1";
const TOKEN_AUDIENCE = "snapbot-widget";
const TOKEN_TTL_SECONDS = 60 * 60;
const MAX_TOKEN_LENGTH = 4096;
const CLOCK_SKEW_SECONDS = 60;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface WidgetSessionClaims {
  version: 1;
  audience: typeof TOKEN_AUDIENCE;
  organizationId: string;
  visitorId: string;
  sessionId: string;
  origin: string | null;
  widgetKeyVersion: number;
  issuedAt: number;
  expiresAt: number;
}

interface SerializedWidgetSessionClaims {
  v: 1;
  aud: typeof TOKEN_AUDIENCE;
  oid: string;
  vid: string;
  sid: string;
  ori: string | null;
  wkv: number;
  iat: number;
  exp: number;
}

export type WidgetSessionVerification =
  | { status: "valid"; claims: WidgetSessionClaims }
  | {
      status:
        | "missing"
        | "malformed"
        | "invalid_signature"
        | "expired"
        | "mismatch";
    };

interface IssueWidgetSessionTokenInput {
  organizationId: string;
  visitorId: string;
  sessionId: string;
  origin?: string | null;
  widgetKeyVersion: number;
  now?: Date;
}

interface VerifyWidgetSessionTokenOptions {
  organizationId?: string;
  origin?: string | null;
  now?: Date;
}

function signingKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ENCRYPTION_SECRET must be configured with at least 32 characters");
  }

  return Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(secret, "utf8"),
      Buffer.from("snapbot-widget-session-v1", "utf8"),
      Buffer.from("hmac-signing", "utf8"),
      32,
    ),
  );
}

function signature(payload: string): Buffer {
  return createHmac("sha256", signingKey()).update(`${TOKEN_PREFIX}.${payload}`).digest();
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function serializeClaims(input: IssueWidgetSessionTokenInput): SerializedWidgetSessionClaims {
  if (!isUuid(input.organizationId) || !isUuid(input.visitorId) || !isUuid(input.sessionId)) {
    throw new Error("Widget session identifiers must be valid UUIDs");
  }
  if (!Number.isSafeInteger(input.widgetKeyVersion) || input.widgetKeyVersion < 1) {
    throw new Error("Widget key version must be a positive integer");
  }

  const origin = input.origin == null ? null : normalizeWidgetOrigin(input.origin);
  if (input.origin != null && !origin) throw new Error("Widget session origin is invalid");

  const issuedAt = Math.floor((input.now ?? new Date()).getTime() / 1000);
  return {
    v: 1,
    aud: TOKEN_AUDIENCE,
    oid: input.organizationId,
    vid: input.visitorId,
    sid: input.sessionId,
    ori: origin,
    wkv: input.widgetKeyVersion,
    iat: issuedAt,
    exp: issuedAt + TOKEN_TTL_SECONDS,
  };
}

export function issueWidgetSessionToken(input: IssueWidgetSessionTokenInput): string {
  const payload = Buffer.from(JSON.stringify(serializeClaims(input)), "utf8").toString(
    "base64url",
  );
  const tokenSignature = signature(payload).toString("base64url");
  return `${TOKEN_PREFIX}.${payload}.${tokenSignature}`;
}

function parseClaims(payload: string): SerializedWidgetSessionClaims | null {
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;
    if (
      parsed.v !== 1 ||
      parsed.aud !== TOKEN_AUDIENCE ||
      !isUuid(parsed.oid) ||
      !isUuid(parsed.vid) ||
      !isUuid(parsed.sid) ||
      (parsed.ori !== null && normalizeWidgetOrigin(parsed.ori as string) !== parsed.ori) ||
      !Number.isSafeInteger(parsed.wkv) ||
      (parsed.wkv as number) < 1 ||
      !Number.isInteger(parsed.iat) ||
      !Number.isInteger(parsed.exp)
    ) {
      return null;
    }
    return parsed as unknown as SerializedWidgetSessionClaims;
  } catch {
    return null;
  }
}

export function verifyWidgetSessionToken(
  token: string | null | undefined,
  options: VerifyWidgetSessionTokenOptions = {},
): WidgetSessionVerification {
  if (!token) return { status: "missing" };
  if (token.length > MAX_TOKEN_LENGTH) return { status: "malformed" };

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX || !parts[1] || !parts[2]) {
    return { status: "malformed" };
  }

  let providedSignature: Buffer;
  try {
    providedSignature = Buffer.from(parts[2], "base64url");
  } catch {
    return { status: "malformed" };
  }

  const expectedSignature = signature(parts[1]);
  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return { status: "invalid_signature" };
  }

  const parsed = parseClaims(parts[1]);
  if (!parsed) return { status: "malformed" };

  const now = Math.floor((options.now ?? new Date()).getTime() / 1000);
  if (
    parsed.iat > now + CLOCK_SKEW_SECONDS ||
    parsed.exp <= now ||
    parsed.exp - parsed.iat !== TOKEN_TTL_SECONDS
  ) {
    return { status: "expired" };
  }

  const expectedOrigin =
    options.origin == null ? options.origin : normalizeWidgetOrigin(options.origin);
  if (
    (options.organizationId && parsed.oid !== options.organizationId) ||
    (options.origin !== undefined && parsed.ori !== (expectedOrigin ?? null))
  ) {
    return { status: "mismatch" };
  }

  return {
    status: "valid",
    claims: {
      version: 1,
      audience: TOKEN_AUDIENCE,
      organizationId: parsed.oid,
      visitorId: parsed.vid,
      sessionId: parsed.sid,
      origin: parsed.ori,
      widgetKeyVersion: parsed.wkv,
      issuedAt: parsed.iat,
      expiresAt: parsed.exp,
    },
  };
}

export function verifyWidgetSessionRequest(
  request: Request,
  options: Omit<VerifyWidgetSessionTokenOptions, "origin"> = {},
): WidgetSessionVerification {
  return verifyWidgetSessionToken(request.headers.get("x-widget-session"), {
    ...options,
    origin: request.headers.get("origin"),
  });
}

export const widgetSessionTtlSeconds = TOKEN_TTL_SECONDS;
