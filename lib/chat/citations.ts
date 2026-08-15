import type { ChatCitation } from "@/types";

function normalizePageUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    // Drop trailing slash for stable dedupe (except root)
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString().toLowerCase();
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * Dedupe citations by page URL (primary) then chunkId, cap at maxSources,
 * and reindex 1..n for display.
 */
export function dedupeCitationsByPageUrl(
  citations: ChatCitation[],
  maxSources = 3
): ChatCitation[] {
  const seenUrls = new Set<string>();
  const seenChunks = new Set<string>();
  const unique: ChatCitation[] = [];

  for (const citation of citations) {
    const urlKey = normalizePageUrl(citation.pageUrl);
    if (seenUrls.has(urlKey)) continue;
    if (seenChunks.has(citation.chunkId)) continue;
    seenUrls.add(urlKey);
    seenChunks.add(citation.chunkId);
    unique.push(citation);
    if (unique.length >= maxSources) break;
  }

  return unique.map((citation, index) => ({
    ...citation,
    index: index + 1,
  }));
}
