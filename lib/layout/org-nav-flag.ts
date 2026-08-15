export function isOrgGroupedNavEnabled(): boolean {
  const value = process.env.ENABLE_ORG_GROUPED_NAV;
  if (value === undefined || value === "") return false;
  return value.toLowerCase() !== "false" && value !== "0";
}
