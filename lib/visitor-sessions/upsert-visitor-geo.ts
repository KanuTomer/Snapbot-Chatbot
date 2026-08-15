import { createAdminClient } from "@/lib/supabase/admin";
import {
  geoResultToSnapshot,
  type GeoIpResult,
  type GeoSnapshot,
} from "@/lib/visitor-sessions/geoip/types";

export type UpsertVisitorGeoInput = {
  organizationId: string;
  anonymousCookie: string;
  ip: string | null;
  geo: GeoIpResult | null;
};

export type UpsertVisitorGeoResult = {
  visitorId: string;
  visitCount: number;
  isReturning: boolean;
  snapshot: GeoSnapshot;
};

export async function upsertVisitorGeo(
  input: UpsertVisitorGeoInput
): Promise<UpsertVisitorGeoResult | null> {
  const admin = createAdminClient();
  const widgetId = input.organizationId;
  const now = new Date().toISOString();
  const snapshot = geoResultToSnapshot(input.ip, input.geo);

  const geoPayload = {
    ...snapshot,
    geo_looked_up_at: input.geo || input.ip ? now : null,
    updated_at: now,
    last_visit_at: now,
  };

  const { data: existing, error: findError } = await admin
    .from("widget_visitors")
    .select("id, visit_count, is_returning")
    .eq("organization_id", input.organizationId)
    .eq("anonymous_cookie", input.anonymousCookie)
    .maybeSingle();

  if (findError) {
    console.error("[visitor-geo] find visitor failed", findError);
    return null;
  }

  if (existing) {
    const visitCount = existing.visit_count + 1;
    const { error: updateError } = await admin
      .from("widget_visitors")
      .update({
        ...geoPayload,
        visit_count: visitCount,
        is_returning: true,
      })
      .eq("id", existing.id);

    if (updateError) {
      console.error("[visitor-geo] update visitor failed", updateError);
      return null;
    }

    return {
      visitorId: existing.id,
      visitCount,
      isReturning: true,
      snapshot,
    };
  }

  const { data: inserted, error: insertError } = await admin
    .from("widget_visitors")
    .insert({
      organization_id: input.organizationId,
      widget_id: widgetId,
      anonymous_cookie: input.anonymousCookie,
      visit_count: 1,
      first_visit_at: now,
      is_returning: false,
      ...geoPayload,
    })
    .select("id, visit_count, is_returning")
    .single();

  if (insertError || !inserted) {
    const { data: raced, error: raceError } = await admin
      .from("widget_visitors")
      .select("id, visit_count, is_returning")
      .eq("organization_id", input.organizationId)
      .eq("anonymous_cookie", input.anonymousCookie)
      .maybeSingle();

    if (raceError || !raced) {
      console.error("[visitor-geo] insert visitor failed", insertError);
      return null;
    }

    const visitCount = raced.visit_count + 1;
    const { error: updateRacedError } = await admin
      .from("widget_visitors")
      .update({
        ...geoPayload,
        visit_count: visitCount,
        is_returning: true,
      })
      .eq("id", raced.id);

    if (updateRacedError) {
      console.error("[visitor-geo] update raced visitor failed", updateRacedError);
      return null;
    }

    return {
      visitorId: raced.id,
      visitCount,
      isReturning: true,
      snapshot,
    };
  }

  return {
    visitorId: inserted.id,
    visitCount: inserted.visit_count,
    isReturning: inserted.is_returning,
    snapshot,
  };
}
