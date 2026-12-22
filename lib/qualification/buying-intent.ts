/**
 * Words and phrases that show buying intent. Matching is whole-word and
 * case-insensitive; a space or hyphen inside a term is optional ("on road"
 * also matches "on-road" and "onroad"), and a trailing `*` matches any word
 * that starts with the term ("बुक*" matches "बुकिंग").
 *
 * A bare "kitna"/"kitne" ("how much/many": mileage, seats) or "available" ("Is
 * AC available?") is not intent, so only price or stock phrasing is listed.
 */
export const DEFAULT_BUYING_INTENT_TERMS: string[] = [
  "price",
  "prices",
  "pricing",
  "cost",
  "costs",
  "quote",
  "quotation",
  "on road",
  "ex showroom",
  "emi",
  "finance",
  "financing",
  "loan",
  "down payment",
  "test drive",
  "book",
  "booking",
  "availability",
  "available now",
  "available today",
  "available immediately",
  "available for delivery",
  "available for booking",
  "available for sale",
  "available for purchase",
  "in stock",
  "delivery",
  "visit",
  "call back",
  "call me",
  "interested",
  "buy",
  "buying",
  "purchase",
  "order",
  "kitne ka",
  "kitne ki",
  "kitne ke",
  "kitne mein",
  "kitne me",
  "kitne paise",
  "kitne rupaye",
  "kitne rupay",
  "kimat",
  "keemat",
  "daam",
  "paise lagenge",
  "कीमत*",
  "दाम*",
  "बुक*",
];

/** Words that are too broad on their own; see the note above. */
export const REJECTED_INTENT_TERMS = ["kitna", "kitne", "available"];

export const INTENT_TERM_PATTERN = /^[\p{L}\p{M}\p{N}' -]+\*?$/u;

/** Why a term can't be used, or null when it's fine. */
export function intentTermProblem(term: string): string | null {
  const trimmed = term.trim();
  if (!INTENT_TERM_PATTERN.test(trimmed)) {
    return `"${trimmed}": use letters, numbers, spaces and hyphens, with an optional * at the end`;
  }
  const base = trimmed.replace(/\*$/, "").trim().toLowerCase();
  if (REJECTED_INTENT_TERMS.includes(base)) {
    return `"${trimmed}" on its own is too broad; use a phrase such as "${base === "available" ? "available now" : "kitne ka"}"`;
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const BOUNDARY = "[^\\p{L}\\p{M}\\p{N}]";

function termSource(term: string): string | null {
  const trimmed = term.trim();
  const prefix = trimmed.endsWith("*");
  const words = trimmed.replace(/\*$/, "").split(/[\s-]+/).filter(Boolean);
  if (words.length === 0) return null;
  const body = words.map(escapeRegExp).join("[\\s-]?");
  return prefix ? body : `${body}(?=$|${BOUNDARY})`;
}

const cache = new Map<string, RegExp | null>();

/** One case-insensitive matcher for all the terms; cached by term list. */
export function intentMatcher(terms: string[]): RegExp | null {
  const key = terms.join("\u0000");
  if (cache.has(key)) return cache.get(key) ?? null;
  const sources = terms.map(termSource).filter((source): source is string => Boolean(source));
  const matcher = sources.length
    ? new RegExp(`(?:^|${BOUNDARY})(?:${sources.join("|")})`, "iu")
    : null;
  if (cache.size > 100) cache.clear();
  cache.set(key, matcher);
  return matcher;
}

export function matchesIntentTerms(text: string, terms: string[]): boolean {
  return intentMatcher(terms)?.test(text) ?? false;
}
