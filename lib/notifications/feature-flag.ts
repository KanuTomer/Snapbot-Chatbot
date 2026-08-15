export function isHotLeadNotificationsEnabled(): boolean {
  const value = process.env.ENABLE_HOT_LEAD_NOTIFICATIONS;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}
