import type { GeoIpResult } from "@/lib/visitor-sessions/geoip/types";

type IpInfoResponse = {
  ip?: string;
  city?: string;
  region?: string;
  country?: string;
  loc?: string;
  timezone?: string;
  org?: string;
  privacy?: {
    vpn?: boolean;
    proxy?: boolean;
    tor?: boolean;
    hosting?: boolean;
  };
};

export type IpInfoLookupResult = {
  ip: string | null;
  geo: GeoIpResult;
};

function parseLoc(loc: string | undefined): {
  latitude: number | null;
  longitude: number | null;
} {
  if (!loc) return { latitude: null, longitude: null };
  const [latStr, lngStr] = loc.split(",");
  const latitude = Number(latStr);
  const longitude = Number(lngStr);
  return {
    latitude: Number.isFinite(latitude) ? latitude : null,
    longitude: Number.isFinite(longitude) ? longitude : null,
  };
}

function mapIpInfo(data: IpInfoResponse, fallbackIp?: string | null): IpInfoLookupResult {
  const { latitude, longitude } = parseLoc(data.loc);

  const isProxy = Boolean(data.privacy?.proxy) || Boolean(data.privacy?.tor);
  const isVpn =
    Boolean(data.privacy?.vpn) ||
    Boolean(data.privacy?.proxy) ||
    Boolean(data.privacy?.hosting);

  return {
    ip: data.ip ?? fallbackIp ?? null,
    geo: {
      country: data.country ?? null,
      region: data.region ?? null,
      city: data.city ?? null,
      latitude,
      longitude,
      timezone: data.timezone ?? null,
      isp: data.org ?? null,
      asn: data.org ?? null,
      isProxy,
      isVpn,
    },
  };
}

export async function lookupIpInfo(
  ip: string | null | undefined,
  token: string
): Promise<IpInfoLookupResult | null> {
  const path = ip ? `/${encodeURIComponent(ip)}` : "/json";
  const url = `https://ipinfo.io${path}?token=${encodeURIComponent(token)}`;

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(4000),
  });

  if (!response.ok) return null;

  const data = (await response.json()) as IpInfoResponse;
  return mapIpInfo(data, ip);
}
