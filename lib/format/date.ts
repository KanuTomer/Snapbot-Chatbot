const STABLE_DATE_LOCALE = "en-US";

/** SSR-safe date label (same output on Node server and browser). */
export function formatStableDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString(STABLE_DATE_LOCALE, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
}

/** SSR-safe date+time label (same output on Node server and browser). */
export function formatStableDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString(STABLE_DATE_LOCALE, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}
