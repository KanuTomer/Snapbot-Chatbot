import { createClient } from "@/lib/supabase/server";

export type TopCountryRow = {
  country: string;
  count: number;
};

export type TopCityRow = {
  city: string;
  country: string | null;
  count: number;
};

export type HeatmapPoint = {
  lat: number;
  lng: number;
  count: number;
};

export type GeoAnalyticsResult = {
  topCountries: TopCountryRow[];
  topCities: TopCityRow[];
  heatmap: HeatmapPoint[];
  from: string;
  to: string;
};

type SessionGeoRow = {
  country: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
};

function defaultRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function getGeoAnalytics(
  organizationId: string,
  range?: { from?: string | null; to?: string | null }
): Promise<GeoAnalyticsResult> {
  const defaults = defaultRange();
  const from = range?.from?.trim() || defaults.from;
  const to = range?.to?.trim() || defaults.to;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("widget_sessions")
    .select("country, city, latitude, longitude")
    .eq("organization_id", organizationId)
    .gte("created_at", from)
    .lte("created_at", to);

  if (error) {
    console.error("[geo-analytics] query failed", error);
    return {
      topCountries: [],
      topCities: [],
      heatmap: [],
      from,
      to,
    };
  }

  const rows = (data ?? []) as SessionGeoRow[];

  const countryCounts = new Map<string, number>();
  const cityCounts = new Map<string, { city: string; country: string | null; count: number }>();
  const heatCounts = new Map<string, HeatmapPoint>();

  for (const row of rows) {
    if (row.country) {
      countryCounts.set(row.country, (countryCounts.get(row.country) ?? 0) + 1);
    }

    if (row.city) {
      const key = `${row.city}::${row.country ?? ""}`;
      const existing = cityCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        cityCounts.set(key, {
          city: row.city,
          country: row.country,
          count: 1,
        });
      }
    }

    if (
      typeof row.latitude === "number" &&
      typeof row.longitude === "number" &&
      Number.isFinite(row.latitude) &&
      Number.isFinite(row.longitude)
    ) {
      const lat = roundCoord(row.latitude);
      const lng = roundCoord(row.longitude);
      const key = `${lat},${lng}`;
      const existing = heatCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        heatCounts.set(key, { lat, lng, count: 1 });
      }
    }
  }

  const topCountries = Array.from(countryCounts.entries())
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const topCities = Array.from(cityCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const heatmap = Array.from(heatCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 200);

  return {
    topCountries,
    topCities,
    heatmap,
    from,
    to,
  };
}
