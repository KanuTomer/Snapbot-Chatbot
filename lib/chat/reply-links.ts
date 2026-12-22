export type ReplyPart =
  | { type: "text"; text: string }
  | { type: "link"; text: string; href: string };

// Markdown links "[label](https://… "optional title")" or bare http(s) URLs.
// Trailing punctuation stays outside a bare URL. Mirrored in public/widget.js.
const LINK_PATTERN =
  /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)(?:\s+"[^"\n]*")?\)|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/g;

function safeHref(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Splits a bot reply into text and safe http(s) links for rendering. */
export function splitReplyLinks(text: string): ReplyPart[] {
  const parts: ReplyPart[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    const [whole, label, markdownUrl, bareUrl] = match;
    const href = safeHref(markdownUrl ?? bareUrl ?? "");
    if (!href) continue;
    if (match.index > last) parts.push({ type: "text", text: text.slice(last, match.index) });
    parts.push({ type: "link", text: label ?? bareUrl ?? whole, href });
    last = match.index + whole.length;
  }
  if (last < text.length) parts.push({ type: "text", text: text.slice(last) });
  return parts;
}
