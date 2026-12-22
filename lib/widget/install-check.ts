export type InstallCheckStatus =
  | "installed"
  | "old_site_id"
  | "not_in_html"
  | "unreachable"
  | "skipped";

export type InstallCheckResult = {
  origin: string;
  status: InstallCheckStatus;
  detail?: string;
};

const MAX_HTML_BYTES = 2_000_000;
const FETCH_TIMEOUT_MS = 8_000;

/**
 * Looks for the widget script tag in a page's HTML. `old_site_id` means a
 * widget.js tag is there but with another ID (for example before a rotation).
 */
export function findWidgetInstall(
  html: string,
  siteId: string
): "installed" | "old_site_id" | "not_in_html" {
  const tags = html.match(/<script\b[^>]*\/widget\.js[^>]*>/gi) ?? [];
  if (tags.length === 0) return "not_in_html";
  const id = siteId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`data-(?:site-id|widget-key)\\s*=\\s*["']${id}["']`, "i");
  const hasCurrentId = tags.some((tag) => pattern.test(tag));
  return hasCurrentId ? "installed" : "old_site_id";
}

/** Only real public HTTPS sites are fetched: no wildcards, localhost or bare IPs. */
export function isCheckableOrigin(origin: string): boolean {
  if (origin.includes("*")) return false;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:") return false;
    const host = url.hostname;
    return host !== "localhost" && !/^[\d.]+$/.test(host) && !host.includes(":");
  } catch {
    return false;
  }
}

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Fetches the site's home page and looks for the install code in its HTML. */
export async function checkOriginInstall(
  origin: string,
  siteId: string,
  fetchImpl: typeof fetch = fetch
): Promise<InstallCheckResult> {
  if (!isCheckableOrigin(origin)) {
    return {
      origin,
      status: "skipped",
      detail: "Wildcard and local addresses can't be fetched. Use Last seen instead.",
    };
  }

  try {
    const response = await fetchImpl(`${origin}/`, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": "SnapBot install check", accept: "text/html" },
    });
    if (!response.ok) {
      return { origin, status: "unreachable", detail: `The site answered ${response.status}.` };
    }
    return { origin, status: findWidgetInstall(await readLimited(response), siteId) };
  } catch (error) {
    return {
      origin,
      status: "unreachable",
      detail: error instanceof Error && error.name === "TimeoutError"
        ? "The site took too long to answer."
        : "The site could not be reached.",
    };
  }
}
