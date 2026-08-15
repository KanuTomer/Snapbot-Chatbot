import { createAdminClient } from "@/lib/supabase/admin";
import { parseUserAgent } from "@/lib/visitor-sessions/parse-ua";
import { sanitizeTelemetryUrl } from "@/lib/visitor-sessions/telemetry-url";
import { parseUtmFromUrls } from "@/lib/visitor-sessions/utm";
import {
  geoResultToSnapshot,
  type GeoIpResult,
  type GeoSnapshot,
} from "@/lib/visitor-sessions/geoip/types";
import type { VisitorSessionInput } from "@/lib/validations/visitor-session";

export type CreateOrTouchSessionResult = {
  visitorId: string;
  sessionId: string;
  isReturning: boolean;
  visitCount: number;
};

export type CreateOrTouchSessionOptions = {
  ip?: string | null;
  geo?: GeoIpResult | null;
};

function nullIfEmpty(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function hasGeoColumns(
  row: { country?: string | null; ip_address?: string | null } | null
): boolean {
  return Boolean(row?.country || row?.ip_address);
}

async function applyGeoToVisitor(
  visitorId: string,
  snapshot: GeoSnapshot,
  now: string
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("widget_visitors")
    .update({
      ...snapshot,
      geo_looked_up_at: now,
      updated_at: now,
    })
    .eq("id", visitorId);

  if (error) {
    console.error("[visitor-sessions] apply geo to visitor failed", error);
  }
}

export async function createOrTouchSession(
  organizationId: string,
  input: VisitorSessionInput,
  options: CreateOrTouchSessionOptions = {}
): Promise<CreateOrTouchSessionResult | null> {
  const admin = createAdminClient();
  const widgetId = organizationId;
  const now = new Date().toISOString();
  const providedSnapshot = geoResultToSnapshot(
    options.ip ?? null,
    options.geo ?? null
  );
  const hasProvidedGeo = Boolean(options.geo || options.ip);

  const { data: existingVisitor, error: findError } = await admin
    .from("widget_visitors")
    .select(
      "id, visit_count, is_returning, ip_address, country, region, city, latitude, longitude, geo_timezone, isp, asn, is_proxy, is_vpn"
    )
    .eq("organization_id", organizationId)
    .eq("anonymous_cookie", input.anonymousCookie)
    .maybeSingle();

  if (findError) {
    console.error("[visitor-sessions] find visitor failed", findError);
    return null;
  }

  let visitorId: string;
  let visitCount: number;
  let isReturning: boolean;
  let sessionSnapshot: GeoSnapshot = {
    ip_address: null,
    country: null,
    region: null,
    city: null,
    latitude: null,
    longitude: null,
    geo_timezone: null,
    isp: null,
    asn: null,
    is_proxy: false,
    is_vpn: false,
  };

  if (existingVisitor) {
    visitorId = existingVisitor.id;
    visitCount = existingVisitor.visit_count;
    isReturning = existingVisitor.is_returning;

    if (hasProvidedGeo && !hasGeoColumns(existingVisitor)) {
      await applyGeoToVisitor(visitorId, providedSnapshot, now);
      sessionSnapshot = providedSnapshot;
    } else if (hasGeoColumns(existingVisitor)) {
      sessionSnapshot = {
        ip_address: existingVisitor.ip_address,
        country: existingVisitor.country,
        region: existingVisitor.region,
        city: existingVisitor.city,
        latitude: existingVisitor.latitude,
        longitude: existingVisitor.longitude,
        geo_timezone: existingVisitor.geo_timezone,
        isp: existingVisitor.isp,
        asn: existingVisitor.asn,
        is_proxy: existingVisitor.is_proxy,
        is_vpn: existingVisitor.is_vpn,
      };
      if (hasProvidedGeo) {
        // Refresh latest geo on visitor when lookup succeeded
        await applyGeoToVisitor(visitorId, providedSnapshot, now);
        sessionSnapshot = providedSnapshot;
      }
    } else if (hasProvidedGeo) {
      await applyGeoToVisitor(visitorId, providedSnapshot, now);
      sessionSnapshot = providedSnapshot;
    }

    if (input.sessionId) {
      const { data: existingSession, error: sessionLookupError } = await admin
        .from("widget_sessions")
        .select("id")
        .eq("id", input.sessionId)
        .eq("visitor_id", visitorId)
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (sessionLookupError) {
        console.error(
          "[visitor-sessions] session lookup failed",
          sessionLookupError
        );
        return null;
      }

      if (existingSession) {
        if (hasProvidedGeo && !hasGeoColumns(existingVisitor)) {
          await applyGeoToVisitor(visitorId, providedSnapshot, now);
        }

        const touchPayload: {
          last_active_at: string;
          current_page?: string;
        } = { last_active_at: now };
        const currentPage = sanitizeTelemetryUrl(input.currentPage);
        if (currentPage) touchPayload.current_page = currentPage;

        const { error: touchError } = await admin
          .from("widget_sessions")
          .update(touchPayload)
          .eq("id", existingSession.id);

        if (touchError) {
          console.error("[visitor-sessions] touch session failed", touchError);
          return null;
        }

        return {
          visitorId,
          sessionId: existingSession.id,
          isReturning,
          visitCount,
        };
      }
    }

    // New session for known visitor — visit_count owned by /visit; mark returning
    isReturning = true;
    const { error: updateVisitorError } = await admin
      .from("widget_visitors")
      .update({
        is_returning: true,
        last_visit_at: now,
        updated_at: now,
      })
      .eq("id", visitorId);

    if (updateVisitorError) {
      console.error(
        "[visitor-sessions] update visitor failed",
        updateVisitorError
      );
      return null;
    }
  } else {
    const insertRow = {
      organization_id: organizationId,
      widget_id: widgetId,
      anonymous_cookie: input.anonymousCookie,
      visit_count: 1,
      first_visit_at: now,
      last_visit_at: now,
      is_returning: false,
      ...(hasProvidedGeo
        ? { ...providedSnapshot, geo_looked_up_at: now }
        : {}),
    };

    const { data: insertedVisitor, error: insertVisitorError } = await admin
      .from("widget_visitors")
      .insert(insertRow)
      .select(
        "id, visit_count, is_returning, ip_address, country, region, city, latitude, longitude, geo_timezone, isp, asn, is_proxy, is_vpn"
      )
      .single();

    if (insertVisitorError || !insertedVisitor) {
      const { data: racedVisitor, error: raceError } = await admin
        .from("widget_visitors")
        .select(
          "id, visit_count, is_returning, ip_address, country, region, city, latitude, longitude, geo_timezone, isp, asn, is_proxy, is_vpn"
        )
        .eq("organization_id", organizationId)
        .eq("anonymous_cookie", input.anonymousCookie)
        .maybeSingle();

      if (raceError || !racedVisitor) {
        console.error(
          "[visitor-sessions] insert visitor failed",
          insertVisitorError
        );
        return null;
      }

      visitorId = racedVisitor.id;
      visitCount = racedVisitor.visit_count;
      isReturning = true;

      if (hasProvidedGeo && !hasGeoColumns(racedVisitor)) {
        await applyGeoToVisitor(visitorId, providedSnapshot, now);
        sessionSnapshot = providedSnapshot;
      } else if (hasGeoColumns(racedVisitor)) {
        sessionSnapshot = {
          ip_address: racedVisitor.ip_address,
          country: racedVisitor.country,
          region: racedVisitor.region,
          city: racedVisitor.city,
          latitude: racedVisitor.latitude,
          longitude: racedVisitor.longitude,
          geo_timezone: racedVisitor.geo_timezone,
          isp: racedVisitor.isp,
          asn: racedVisitor.asn,
          is_proxy: racedVisitor.is_proxy,
          is_vpn: racedVisitor.is_vpn,
        };
      }

      const { error: updateRacedError } = await admin
        .from("widget_visitors")
        .update({
          is_returning: true,
          last_visit_at: now,
          updated_at: now,
        })
        .eq("id", visitorId);

      if (updateRacedError) {
        console.error(
          "[visitor-sessions] update raced visitor failed",
          updateRacedError
        );
        return null;
      }
    } else {
      visitorId = insertedVisitor.id;
      visitCount = insertedVisitor.visit_count;
      isReturning = insertedVisitor.is_returning;
      if (hasProvidedGeo) {
        sessionSnapshot = providedSnapshot;
      }
    }
  }

  const parsedUa = parseUserAgent(input.userAgent);
  const parsedUtm = parseUtmFromUrls(input.landingPage, input.currentPage);
  const referrer = sanitizeTelemetryUrl(input.referrer);
  const landingPage = sanitizeTelemetryUrl(input.landingPage);
  const currentPage = sanitizeTelemetryUrl(input.currentPage);

  const { data: session, error: insertSessionError } = await admin
    .from("widget_sessions")
    .insert({
      visitor_id: visitorId,
      organization_id: organizationId,
      widget_id: widgetId,
      referrer,
      landing_page: landingPage,
      current_page: currentPage,
      browser: nullIfEmpty(input.browser) ?? parsedUa.browser,
      os: nullIfEmpty(input.os) ?? parsedUa.os,
      device: nullIfEmpty(input.device) ?? parsedUa.device,
      language: nullIfEmpty(input.language),
      timezone: nullIfEmpty(input.timezone),
      utm_source: nullIfEmpty(input.utmSource) ?? parsedUtm.utm_source,
      utm_medium: nullIfEmpty(input.utmMedium) ?? parsedUtm.utm_medium,
      utm_campaign: nullIfEmpty(input.utmCampaign) ?? parsedUtm.utm_campaign,
      utm_term: nullIfEmpty(input.utmTerm) ?? parsedUtm.utm_term,
      utm_content: nullIfEmpty(input.utmContent) ?? parsedUtm.utm_content,
      ...sessionSnapshot,
      created_at: now,
      last_active_at: now,
    })
    .select("id")
    .single();

  if (insertSessionError || !session) {
    console.error(
      "[visitor-sessions] insert session failed",
      insertSessionError
    );
    return null;
  }

  return {
    visitorId,
    sessionId: session.id,
    isReturning,
    visitCount,
  };
}
