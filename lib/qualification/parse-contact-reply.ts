const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_REGEX = /(?:\+?\d[\d\s().-]{7,}\d)/;

export type ParsedContactReply = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

function clean(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized.length > 0 ? normalized : null;
}

function extractName(text: string, email: string | null, phone: string | null): string | null {
  let remainder = text;
  if (email) remainder = remainder.replace(email, " ");
  if (phone) remainder = remainder.replace(phone, " ");

  remainder = remainder
    .replace(
      /\b(my name is|i am|i'm|naam|name|email|phone|whatsapp|mobile|number|call me|contact)\b/gi,
      " "
    )
    .replace(/[,\n|;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!remainder) return null;

  // Prefer a short human-looking token sequence (1–4 words, letters)
  const candidate = remainder.split(" ").slice(0, 4).join(" ");
  if (!/^[A-Za-z\u0900-\u097F .'-]{2,60}$/.test(candidate)) return null;
  if (candidate.length < 2) return null;
  if (/\d/.test(candidate)) return null;

  return clean(candidate);
}

/**
 * Lightweight sync parser for lead-capture replies.
 * Extracts email, phone/WhatsApp, and a best-effort name from free text.
 */
export function parseContactReply(text: string): ParsedContactReply {
  const email = clean(text.match(EMAIL_REGEX)?.[0] ?? null);
  const phone = clean(text.match(PHONE_REGEX)?.[0] ?? null);
  const name = extractName(text, email, phone);

  return { name, email, phone };
}

export function hasParsedContact(parsed: ParsedContactReply): boolean {
  return Boolean(parsed.name || parsed.email || parsed.phone);
}
