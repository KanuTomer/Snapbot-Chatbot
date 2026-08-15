import { ExternalLink } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  HeatmapPoint,
  TopCityRow,
  TopCountryRow,
} from "@/lib/visitor-sessions/geo-analytics";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type GeoAnalyticsTablesProps = {
  topCountries: TopCountryRow[];
  topCities: TopCityRow[];
  heatmap: HeatmapPoint[];
};

export function GeoAnalyticsTables({
  topCountries,
  topCities,
  heatmap,
}: GeoAnalyticsTablesProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Top countries</CardTitle>
          <CardDescription>Sessions by country (last 30 days)</CardDescription>
        </CardHeader>
        <CardContent>
          {topCountries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No geo data yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Country</TableHead>
                  <TableHead className="text-right">Sessions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topCountries.map((row) => (
                  <TableRow key={row.country}>
                    <TableCell>{row.country}</TableCell>
                    <TableCell className="text-right">{row.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Top cities</CardTitle>
          <CardDescription>Sessions by city (last 30 days)</CardDescription>
        </CardHeader>
        <CardContent>
          {topCities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No geo data yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>City</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead className="text-right">Sessions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topCities.map((row) => (
                  <TableRow key={`${row.city}-${row.country ?? ""}`}>
                    <TableCell>{row.city}</TableCell>
                    <TableCell>{row.country ?? "—"}</TableCell>
                    <TableCell className="text-right">{row.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Heatmap data</CardTitle>
          <CardDescription>
            Lat/lng density points for map rendering (rounded to 0.01°)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {heatmap.length === 0 ? (
            <p className="text-sm text-muted-foreground">No heatmap points yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Latitude</TableHead>
                  <TableHead>Longitude</TableHead>
                  <TableHead className="text-right">Sessions</TableHead>
                  <TableHead className="text-right">Map</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {heatmap.slice(0, 50).map((point) => (
                  <TableRow key={`${point.lat},${point.lng}`}>
                    <TableCell>{point.lat}</TableCell>
                    <TableCell>{point.lng}</TableCell>
                    <TableCell className="text-right">{point.count}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        render={
                          <a
                            href={`https://www.google.com/maps?q=${point.lat},${point.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          />
                        }
                      >
                        Open map
                        <ExternalLink data-icon="inline-end" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
