export function isWidgetVisitorSessionsEnabled(): boolean {
  const value = process.env.ENABLE_WIDGET_VISITOR_SESSIONS;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}
