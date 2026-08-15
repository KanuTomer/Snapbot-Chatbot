import { createAdminClient } from "@/lib/supabase/admin";

export type RateLimitKind = "chat" | "read" | "auth_fail";

type RateLimitConfig = {
  windowSeconds: number;
  limit: number;
};

const DEFAULT_LIMITS: Record<RateLimitKind, RateLimitConfig> = {
  chat: { windowSeconds: 60, limit: 20 },
  read: { windowSeconds: 60, limit: 60 },
  auth_fail: { windowSeconds: 60, limit: 30 },
};

const ORG_CHAT_LIMIT = Number(process.env.API_RATE_LIMIT_ORG_CHAT_PER_MIN ?? 40);

function configFor(kind: RateLimitKind): RateLimitConfig {
  const defaults = DEFAULT_LIMITS[kind];
  if (kind === "chat") {
    return {
      windowSeconds: defaults.windowSeconds,
      limit: Number(process.env.API_RATE_LIMIT_CHAT_PER_MIN ?? defaults.limit),
    };
  }
  if (kind === "read") {
    return {
      windowSeconds: defaults.windowSeconds,
      limit: Number(process.env.API_RATE_LIMIT_READ_PER_MIN ?? defaults.limit),
    };
  }
  return defaults;
}

type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

async function incrementBucket(
  bucketKey: string,
  kind: RateLimitKind
): Promise<RateLimitResult> {
  const { windowSeconds, limit } = configFor(kind);
  const admin = createAdminClient();

  const { data, error } = await admin.rpc("increment_rate_limit_bucket", {
    p_bucket_key: bucketKey,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  });

  if (error || !data) {
    return { allowed: true, remaining: limit, retryAfterSeconds: 0 };
  }

  const row = data as {
    allowed?: boolean;
    remaining?: number;
    retry_after_seconds?: number;
  };

  return {
    allowed: row.allowed !== false,
    remaining: row.remaining ?? 0,
    retryAfterSeconds: row.retry_after_seconds ?? 0,
  };
}

export async function checkTokenRateLimit(
  tokenId: string,
  kind: RateLimitKind
): Promise<RateLimitResult> {
  return incrementBucket(`token:${tokenId}:${kind}:1m`, kind);
}

export async function checkOrgChatRateLimit(
  orgId: string
): Promise<RateLimitResult> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("increment_rate_limit_bucket", {
    p_bucket_key: `org:${orgId}:chat:1m`,
    p_window_seconds: 60,
    p_limit: ORG_CHAT_LIMIT,
  });

  if (error || !data) {
    return { allowed: true, remaining: ORG_CHAT_LIMIT, retryAfterSeconds: 0 };
  }

  const row = data as {
    allowed?: boolean;
    remaining?: number;
    retry_after_seconds?: number;
  };

  return {
    allowed: row.allowed !== false,
    remaining: row.remaining ?? 0,
    retryAfterSeconds: row.retry_after_seconds ?? 0,
  };
}

export async function checkAuthFailRateLimit(
  ip: string
): Promise<RateLimitResult> {
  return incrementBucket(`ip:${ip}:auth_fail:1m`, "auth_fail");
}

export function rateLimitResponse(retryAfterSeconds: number): Response {
  return Response.json(
    {
      error: "rate_limit_exceeded",
      message: "Too many requests. Please retry later.",
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}

export async function cleanupRateLimitBuckets(): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("cleanup_rate_limit_buckets", {
    p_older_than_hours: 24,
  });
  if (error) return 0;
  return typeof data === "number" ? data : 0;
}
