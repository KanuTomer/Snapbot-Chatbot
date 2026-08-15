export type GeoIpResult = {
  country: string | null;
  region: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string | null;
  isp: string | null;
  asn: string | null;
  isProxy: boolean;
  isVpn: boolean;
};

export type GeoSnapshot = {
  ip_address: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  geo_timezone: string | null;
  isp: string | null;
  asn: string | null;
  is_proxy: boolean;
  is_vpn: boolean;
};

export function geoResultToSnapshot(
  ip: string | null,
  geo: GeoIpResult | null
): GeoSnapshot {
  return {
    ip_address: ip,
    country: geo?.country ?? null,
    region: geo?.region ?? null,
    city: geo?.city ?? null,
    latitude: geo?.latitude ?? null,
    longitude: geo?.longitude ?? null,
    geo_timezone: geo?.timezone ?? null,
    isp: geo?.isp ?? null,
    asn: geo?.asn ?? null,
    is_proxy: geo?.isProxy ?? false,
    is_vpn: geo?.isVpn ?? false,
  };
}
