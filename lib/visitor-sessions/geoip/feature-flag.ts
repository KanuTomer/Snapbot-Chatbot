export function isWidgetGeoIpEnabled(): boolean {
  const value = process.env.ENABLE_WIDGET_GEOIP;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}
