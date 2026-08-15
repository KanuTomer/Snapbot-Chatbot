import { createHash } from "crypto";

import { createAdminClient } from "@/lib/supabase/admin";
import { lookupIpApi } from "@/lib/visitor-sessions/geoip/providers/ip-api";
import { lookupIpInfo } from "@/lib/visitor-sessions/geoip/providers/ipinfo";
import type { GeoIpResult } from "@/lib/visitor-sessions/geoip/types";
import type { Json } from "@/types/database";

const CACHE_TTL_MS = 15 * 60 * 1000;
const EGRESS_CACHE_KEY = "__egress__";

type MemoryCacheEntry = {
  expiresAt: number;
  value: ResolvedGeo;
};

export type ResolvedGeo = {
  ip: string | null;
  geo: GeoIpResult | null;
  source: "client" | "egress";
};

const EMPTY_RESULT: ResolvedGeo = { ip: null, geo: null, source: "client" };

// Fast in-process L1 cache. The Postgres-backed `geoip_cache` table (below)
// is the shared L2 cache so every server instance benefits from a single
// provider lookup per IP, not just the instance that first saw it.
const memoryCache = new Map<string, MemoryCacheEntry>();

function hashCacheKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

async function readSharedCache(ipHash: string): Promise<ResolvedGeo | undefined> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("geoip_cache")
      .select("payload, expires_at")
      .eq("ip_hash", ipHash)
      .maybeSingle();

    if (!data) return undefined;
    if (new Date(data.expires_at).getTime() <= Date.now()) return undefined;
    return data.payload as unknown as ResolvedGeo;
  } catch (error) {
    console.error("[geoip] shared cache read failed", error);
    return undefined;
  }
}

async function writeSharedCache(ipHash: string, value: ResolvedGeo): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("geoip_cache").upsert({
      ip_hash: ipHash,
      payload: value as unknown as Json,
      expires_at: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
    });
  } catch (error) {
    console.error("[geoip] shared cache write failed", error);
  }
}

export function isLookupableIp(ip: string | null | undefined): ip is string {
  if (!ip || ip === "unknown") return false;
  const value = ip.trim().toLowerCase();
  if (!value) return false;
  if (value === "127.0.0.1" || value === "::1" || value === "localhost") {
    return false;
  }
  if (
    value.startsWith("10.") ||
    value.startsWith("192.168.") ||
    value.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(value)
  ) {
    return false;
  }
  if (value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80")) {
    return false;
  }
  return true;
}

async function fetchProvider(ip?: string | null): Promise<ResolvedGeo | null> {
  const token = process.env.IPINFO_TOKEN?.trim();
  if (token) {
    const result = await lookupIpInfo(ip, token);
    if (!result) return null;
    return {
      ip: result.ip,
      geo: result.geo,
      source: ip ? "client" : "egress",
    };
  }

  const result = await lookupIpApi(ip);
  if (!result) return null;
  return {
    ip: result.ip,
    geo: result.geo,
    source: ip ? "client" : "egress",
  };
}

/** @deprecated Prefer resolveVisitorGeo — kept for direct public-IP lookups */
export async function lookupGeo(ip: string): Promise<GeoIpResult | null> {
  const resolved = await resolveVisitorGeo(ip);
  return resolved.geo;
}

/**
 * Resolve geo for a client IP. Private/local/unknown IPs fall back to
 * provider egress autodetection (needed for localhost/dev). Results are
 * cached in-process (fast path) and in the shared `geoip_cache` Postgres
 * table (shared across server instances) for 15 minutes.
 */
export async function resolveVisitorGeo(
  rawIp: string | null | undefined
): Promise<ResolvedGeo> {
  const lookupable = isLookupableIp(rawIp);
  const cacheKey = lookupable ? rawIp : EGRESS_CACHE_KEY;

  const memoryHit = memoryCache.get(cacheKey);
  if (memoryHit && memoryHit.expiresAt > Date.now()) {
    return memoryHit.value;
  }

  const ipHash = hashCacheKey(cacheKey);
  const sharedHit = await readSharedCache(ipHash);
  if (sharedHit) {
    memoryCache.set(cacheKey, {
      value: sharedHit,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return sharedHit;
  }

  let resolved: ResolvedGeo | null = null;
  try {
    resolved = lookupable
      ? await fetchProvider(rawIp)
      : await fetchProvider(null);
  } catch (error) {
    console.error("[geoip] lookup failed", error);
    resolved = null;
  }

  const value = resolved ?? EMPTY_RESULT;
  memoryCache.set(cacheKey, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  await writeSharedCache(ipHash, value);

  return value;
}
