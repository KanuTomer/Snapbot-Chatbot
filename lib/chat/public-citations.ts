import { createHmac, hkdfSync } from "node:crypto";

import type { ChatCitation, PublicChatCitation } from "@/types";

const MAX_PUBLIC_CITATIONS = 3;
const MAX_TITLE_LENGTH = 300;

function isPrivateIpv4(hostname: string): boolean {
  const octets = hostname.split(".").map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPublicHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host === "::" ||
    host === "::1" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return false;
  }
  return !isPrivateIpv4(host);
}

export function sanitizePublicCitationUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (!isPublicHostname(url.hostname)) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export function toPublicChatCitation(citation: ChatCitation): PublicChatCitation | null {
  const pageUrl = sanitizePublicCitationUrl(citation.pageUrl);
  if (!pageUrl || !Number.isInteger(citation.index) || citation.index < 1) return null;

  const pageTitle =
    (citation.pageTitle?.trim() || new URL(pageUrl).hostname).slice(0, MAX_TITLE_LENGTH);
  return { index: citation.index, pageTitle, pageUrl };
}

/** Removes retrieval-only identifiers/scores and limits the public response. */
export function toPublicChatCitations(citations: ChatCitation[]): PublicChatCitation[] {
  const output: PublicChatCitation[] = [];
  const seen = new Set<string>();

  for (const citation of citations) {
    const safe = toPublicChatCitation(citation);
    if (!safe || seen.has(safe.pageUrl)) continue;
    seen.add(safe.pageUrl);
    output.push(safe);
    if (output.length === MAX_PUBLIC_CITATIONS) break;
  }
  return output;
}

function sourceToken(chunkId: string): string {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ENCRYPTION_SECRET must be configured with at least 32 characters");
  }
  const key = Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(secret, "utf8"),
      Buffer.from("snapbot-public-citation-v1", "utf8"),
      Buffer.from("source-token", "utf8"),
      32
    )
  );
  return `src_${createHmac("sha256", key)
    .update(chunkId)
    .digest("base64url")
    .slice(0, 24)}`;
}

/** Backward-compatible shape without exposing a database chunk UUID. */
export function toLegacyPublicChatCitations(
  citations: ChatCitation[]
): ChatCitation[] {
  const output: ChatCitation[] = [];
  const seen = new Set<string>();
  for (const citation of citations) {
    const safe = toPublicChatCitation(citation);
    if (!safe || seen.has(safe.pageUrl)) continue;
    seen.add(safe.pageUrl);
    output.push({
      ...safe,
      chunkId: sourceToken(citation.chunkId),
      similarity: Number.isFinite(citation.similarity)
        ? Math.max(0, Math.min(1, citation.similarity))
        : 0,
    });
    if (output.length === MAX_PUBLIC_CITATIONS) break;
  }
  return output;
}
