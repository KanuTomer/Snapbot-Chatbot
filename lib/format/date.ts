// A fixed locale and time zone give the same output on the server and in
// every browser, matching the rest of the app: "9 Nov 2026, 3:28 pm IST".
const istDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const istDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function toDate(value: string | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** SSR-safe date label in IST, e.g. "9 Nov 2026". */
export function formatStableDate(value: string | Date): string {
  const date = toDate(value);
  return date ? istDate.format(date) : "";
}

/** SSR-safe date and time label in IST, e.g. "9 Nov 2026, 3:28 pm IST". */
export function formatStableDateTime(value: string | Date): string {
  const date = toDate(value);
  return date ? `${istDateTime.format(date)} IST` : "";
}
