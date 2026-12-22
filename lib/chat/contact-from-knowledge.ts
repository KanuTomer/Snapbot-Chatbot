import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatContactInfo } from "@/types";

const CONTACT_PAGE_RE = /contact|support|help|about|reach-us|get-in-touch/i;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// 1800/1860 plus 6–7 digits in any grouping ("1800-123-4567", "1800 1234 567").
const TOLL_FREE_RE = /(?<![\w])(?:1800|1860)(?:[\s-]?\d){6,7}(?![\w])/g;
// Candidate numbers: 8–12 digits with optional separators, never part of a
// longer digit run or word. Each candidate is validated by isValidIndianPhone.
const PHONE_RE =
  /(?<![\w+])(?:\+91[\s-]?)?(?:\(\d{2,5}\)[\s-]?)?\d(?:[\s-]?\d){7,11}(?![\w])/g;
// Link targets carry IDs (e.g. facebook profile ids) that look like numbers.
const LINK_RE = /https?:\/\/[^\s)"']+|\]\([^)]*\)/g;

const MAX_PER_TYPE = 3;

/** Same number in different groupings or with/without +91 shares one key. */
function numberKey(value: string): string {
  return value.replace(/\D/g, "").slice(-10);
}

const textKey = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

function dedupeLimit(
  values: string[],
  key: (value: string) => string = textKey,
  limit = MAX_PER_TYPE
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = key(value);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(value.trim());
    if (result.length >= limit) break;
  }
  return result;
}

/**
 * An Indian mobile (10 digits starting 6–9, optional +91/0), a landline written
 * with its STD code (leading 0 or bracketed code), or any number explicitly
 * prefixed +91. Bare digit runs such as IDs or batch numbers are rejected.
 */
function isValidIndianPhone(value: string): boolean {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("1800") || digits.startsWith("1860")) return false;

  if (trimmed.startsWith("+91")) {
    return digits.length === 12;
  }
  if (/^[6-9]\d{9}$/.test(digits) || /^0[6-9]\d{9}$/.test(digits)) return true;
  // STD landline: 0 + area code + number, 11 digits in total.
  if (digits.length === 11 && digits.startsWith("0")) return true;
  if (trimmed.startsWith("(") && digits.length >= 10 && digits.length <= 11) return true;
  return false;
}

export function extractContactFromMarkdown(content: string): ChatContactInfo {
  const emails = dedupeLimit(content.match(EMAIL_RE) ?? []);
  const text = content.replace(LINK_RE, " ");

  const tollFreeRaw = text.match(TOLL_FREE_RE) ?? [];
  const tollFree = dedupeLimit(
    tollFreeRaw.map((n) => n.replace(/\s+/g, " ").trim()),
    numberKey
  );

  const tollFreeDigits = new Set(
    tollFree.map((n) => n.replace(/\D/g, ""))
  );

  const phonesRaw = (text.match(PHONE_RE) ?? []).filter((phone) => {
    const digits = phone.replace(/\D/g, "");
    if (tollFreeDigits.has(digits)) return false;
    return isValidIndianPhone(phone);
  });

  const phones = dedupeLimit(
    phonesRaw.map((n) => n.replace(/\s+/g, " ").trim()),
    numberKey
  );

  return { emails, phones, tollFree };
}

export function hasAnyContact(contact: ChatContactInfo): boolean {
  return (
    contact.emails.length > 0 ||
    contact.phones.length > 0 ||
    contact.tollFree.length > 0 ||
    (contact.whatsapp?.length ?? 0) > 0
  );
}

export const EMPTY_CONTACT_INFO: ChatContactInfo = { emails: [], phones: [], tollFree: [] };

export type ConfiguredContacts = {
  phone?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  extra?: Array<{ kind: "phone" | "whatsapp" | "email"; value: string; label: string | null }>;
};

/**
 * Put the org's configured contacts first, so no-answers and the widget's
 * contact block name them ahead of anything found in the knowledge. The
 * usual limit of 3 per type never drops a configured entry.
 */
export function withPrimaryContact(
  contact: ChatContactInfo,
  configured: ConfiguredContacts
): ChatContactInfo {
  const extra = configured.extra ?? [];
  const ofKind = (kind: "phone" | "whatsapp" | "email", main?: string | null) =>
    [main, ...extra.filter((entry) => entry.kind === kind).map((entry) => entry.value)]
      .map((value) => value?.trim())
      .filter((value): value is string => Boolean(value));

  const phones = ofKind("phone", configured.phone);
  const emails = ofKind("email", configured.email);
  const whatsapp = ofKind("whatsapp", configured.whatsapp);
  const labels: Record<string, string> = {};
  for (const entry of extra) {
    if (entry.label) labels[entry.value.trim()] = entry.label;
  }

  return {
    emails: dedupeLimit([...emails, ...contact.emails], textKey, Math.max(MAX_PER_TYPE, emails.length)),
    phones: dedupeLimit([...phones, ...contact.phones], numberKey, Math.max(MAX_PER_TYPE, phones.length)),
    tollFree: contact.tollFree,
    ...(whatsapp.length
      ? { whatsapp: dedupeLimit(whatsapp, numberKey, whatsapp.length) }
      : {}),
    ...(Object.keys(labels).length ? { labels } : {}),
  };
}

export type PrimaryContact = { kind: "phone" | "email"; value: string };

const INDIAN_MOBILE = /^(?:\+?91)?([6-9]\d{9})$/;

/**
 * The single contact a no-answer reply should name: an Indian mobile number if
 * one is known (pages are ordered contact-page first), then any other phone or
 * toll-free number, then an email.
 */
export function pickPrimaryContact(
  contact: ChatContactInfo,
  options: { preferEmail?: boolean } = {}
): PrimaryContact | null {
  // A visitor who declined calls and WhatsApp is pointed to email when known.
  if (options.preferEmail && contact.emails[0]) {
    return { kind: "email", value: contact.emails[0] };
  }
  for (const phone of contact.phones) {
    const mobile = phone.replace(/[\s().-]/g, "").match(INDIAN_MOBILE);
    if (mobile) {
      const digits = mobile[1];
      return { kind: "phone", value: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
    }
  }
  const phone = contact.phones[0] ?? contact.tollFree[0];
  if (phone) return { kind: "phone", value: phone };
  const email = contact.emails[0];
  return email ? { kind: "email", value: email } : null;
}

type ContactPageRow = { title: string | null; url: string; markdown_content: string | null };

const CONTACT_PAGE_BATCH = 200;
const CONTACT_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHED_CONTACTS = 100;

const contactCache = new Map<string, { contact: ChatContactInfo; at: number }>();

export type OrgContactLookup = {
  contact: ChatContactInfo;
  /** Imported pages scanned; 0 when the result came from the cache. */
  pagesScanned: number;
  cached: boolean;
};

/**
 * Reads every imported page in batches, so PostgREST's row cap can't drop
 * pages. Returns null when a batch fails, matching the old empty result.
 */
async function readContactPages(orgId: string): Promise<ContactPageRow[] | null> {
  const admin = createAdminClient();
  const pages: ContactPageRow[] = [];

  for (let from = 0; ; from += CONTACT_PAGE_BATCH) {
    const { data, error } = await admin
      .from("imported_pages")
      .select("title, url, markdown_content, import_jobs!inner(organization_id)")
      .eq("import_jobs.organization_id", orgId)
      .not("markdown_content", "is", null)
      .order("id")
      .range(from, from + CONTACT_PAGE_BATCH - 1);

    if (error) return null;
    pages.push(...(data ?? []));
    if (!data || data.length < CONTACT_PAGE_BATCH) return pages;
  }
}

/**
 * Contacts found in the org's imported pages. Results are remembered per
 * knowledge revision: any knowledge change bumps the revision, so a stale
 * entry is never read. Without a revision every call scans the pages.
 */
export async function extractOrgContactInfo(
  orgId: string,
  options: { knowledgeRevision?: number } = {}
): Promise<OrgContactLookup> {
  const { knowledgeRevision } = options;
  const key = knowledgeRevision === undefined ? null : `${orgId}:${knowledgeRevision}`;

  if (key) {
    const hit = contactCache.get(key);
    if (hit && Date.now() - hit.at < CONTACT_CACHE_TTL_MS) {
      return { contact: hit.contact, pagesScanned: 0, cached: true };
    }
    contactCache.delete(key);
  }

  const pages = await readContactPages(orgId);
  // A failed read is not remembered, so the next no-answer tries again.
  if (!pages) return { contact: { ...EMPTY_CONTACT_INFO }, pagesScanned: 0, cached: false };

  const contact = mergePageContacts(pages);
  if (key) {
    if (contactCache.size >= MAX_CACHED_CONTACTS) {
      const oldest = contactCache.keys().next().value;
      if (oldest) contactCache.delete(oldest);
    }
    contactCache.set(key, { contact, at: Date.now() });
  }
  return { contact, pagesScanned: pages.length, cached: false };
}

/** Clears remembered contacts (for tests). */
export function clearOrgContactCache(): void {
  contactCache.clear();
}

function mergePageContacts(pages: ContactPageRow[]): ChatContactInfo {
  if (!pages.length) {
    return { emails: [], phones: [], tollFree: [] };
  }

  const sorted = [...pages].sort((a, b) => {
    const aScore = scoreContactPage(a.url, a.title);
    const bScore = scoreContactPage(b.url, b.title);
    return bScore - aScore;
  });

  const merged: ChatContactInfo = { emails: [], phones: [], tollFree: [] };

  for (const page of sorted) {
    if (!page.markdown_content) continue;
    const extracted = extractContactFromMarkdown(page.markdown_content);
    merged.emails.push(...extracted.emails);
    merged.phones.push(...extracted.phones);
    merged.tollFree.push(...extracted.tollFree);
  }

  return {
    emails: dedupeLimit(merged.emails),
    phones: dedupeLimit(merged.phones, numberKey),
    tollFree: dedupeLimit(merged.tollFree, numberKey),
  };
}

function scoreContactPage(url: string, title: string | null): number {
  let score = 0;
  if (CONTACT_PAGE_RE.test(url)) score += 2;
  if (title && CONTACT_PAGE_RE.test(title)) score += 2;
  return score;
}
