import type { GeoIpResult } from "@/lib/visitor-sessions/geoip/types";

type IpApiResponse = {
  status?: string;
  message?: string;
  query?: string;
  country?: string;
  regionName?: string;
  city?: string;
  lat?: number;
  lon?: number;
  timezone?: string;
  isp?: string;
  as?: string;
  proxy?: boolean;
  hosting?: boolean;
};

export type IpApiLookupResult = {
  ip: string | null;
  geo: GeoIpResult;
};

export async function lookupIpApi(
  ip?: string | null
): Promise<IpApiLookupResult | null> {
  const fields =
    "status,message,query,country,regionName,city,lat,lon,timezone,isp,as,proxy,hosting";
  const path = ip ? `/${encodeURIComponent(ip)}` : "";
  const url = `http://ip-api.com/json${path}?fields=${fields}`;

  const response = await fetch(url, {
    signal: AbortSignal.timeout(4000),
  });

  if (!response.ok) return null;

  const data = (await response.json()) as IpApiResponse;
  if (data.status !== "success") return null;

  const isProxy = Boolean(data.proxy);
  const isVpn = Boolean(data.proxy) || Boolean(data.hosting);

  return {
    ip: data.query ?? ip ?? null,
    geo: {
      country: data.country ?? null,
      region: data.regionName ?? null,
      city: data.city ?? null,
      latitude: typeof data.lat === "number" ? data.lat : null,
      longitude: typeof data.lon === "number" ? data.lon : null,
      timezone: data.timezone ?? null,
      isp: data.isp ?? null,
      asn: data.as ?? null,
      isProxy,
      isVpn,
    },
  };
}
