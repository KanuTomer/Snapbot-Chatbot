import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { isWidgetVisitorSessionsEnabled } from "@/lib/visitor-sessions/feature-flag";
import { getGeoAnalytics } from "@/lib/visitor-sessions/geo-analytics";
import { isWidgetGeoIpEnabled } from "@/lib/visitor-sessions/geoip/feature-flag";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!isWidgetVisitorSessionsEnabled() || !isWidgetGeoIpEnabled()) {
    const emptyFrom = new Date(
      Date.now() - 30 * 24 * 60 * 60 * 1000
    ).toISOString();
    const emptyTo = new Date().toISOString();
    return NextResponse.json({
      topCountries: [],
      topCities: [],
      heatmap: [],
      from: emptyFrom,
      to: emptyTo,
    });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const analytics = await getGeoAnalytics(orgId, { from, to });
  return NextResponse.json(analytics);
}
