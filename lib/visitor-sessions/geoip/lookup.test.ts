import { describe, expect, it } from "vitest";

import { isLookupableIp } from "@/lib/visitor-sessions/geoip/lookup";
import { isWidgetGeoIpEnabled } from "@/lib/visitor-sessions/geoip/feature-flag";
import { geoResultToSnapshot } from "@/lib/visitor-sessions/geoip/types";

describe("isLookupableIp", () => {
  it("rejects private and unknown ips", () => {
    expect(isLookupableIp("unknown")).toBe(false);
    expect(isLookupableIp("127.0.0.1")).toBe(false);
    expect(isLookupableIp("::1")).toBe(false);
    expect(isLookupableIp("10.0.0.1")).toBe(false);
    expect(isLookupableIp("192.168.1.1")).toBe(false);
    expect(isLookupableIp("172.16.0.1")).toBe(false);
  });

  it("accepts public ips", () => {
    expect(isLookupableIp("8.8.8.8")).toBe(true);
    expect(isLookupableIp("1.1.1.1")).toBe(true);
  });
});

describe("isWidgetGeoIpEnabled", () => {
  it("defaults to enabled", () => {
    const prev = process.env.ENABLE_WIDGET_GEOIP;
    delete process.env.ENABLE_WIDGET_GEOIP;
    expect(isWidgetGeoIpEnabled()).toBe(true);
    if (prev !== undefined) process.env.ENABLE_WIDGET_GEOIP = prev;
  });
});

describe("geoResultToSnapshot", () => {
  it("maps geo result fields", () => {
    expect(
      geoResultToSnapshot("1.2.3.4", {
        country: "India",
        region: "Delhi",
        city: "New Delhi",
        latitude: 28.6,
        longitude: 77.2,
        timezone: "Asia/Kolkata",
        isp: "Example ISP",
        asn: "AS123",
        isProxy: false,
        isVpn: true,
      })
    ).toEqual({
      ip_address: "1.2.3.4",
      country: "India",
      region: "Delhi",
      city: "New Delhi",
      latitude: 28.6,
      longitude: 77.2,
      geo_timezone: "Asia/Kolkata",
      isp: "Example ISP",
      asn: "AS123",
      is_proxy: false,
      is_vpn: true,
    });
  });
});
