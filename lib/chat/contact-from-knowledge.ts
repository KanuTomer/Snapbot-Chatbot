import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatContactInfo } from "@/types";

const CONTACT_PAGE_RE = /contact|support|help|about|reach-us|get-in-touch/i;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const TOLL_FREE_RE = /\b(?:1800|1860)[\s-]?\d{3}[\s-]?\d{4}\b/g;
const PHONE_RE =
  /(?:\+91[\s-]?)?(?:\(\d{2,5}\)[\s-]?)?(?:[6-9]\d{4}[\s-]?\d{5}|\d{4}[\s-]?\d{4,6})\b/g;

const MAX_PER_TYPE = 3;

function dedupeLimit(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = value.toLowerCase().replace(/\s+/g, " ").trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(value.trim());
    if (result.length >= MAX_PER_TYPE) break;
  }
  return result;
}

function isLikelyFalsePositivePhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 10) return true;
  if (/^20\d{2}$/.test(digits.slice(0, 4))) return true;
  if (/^19\d{2}$/.test(digits.slice(0, 4))) return true;
  return false;
}

export function extractContactFromMarkdown(content: string): ChatContactInfo {
  const emails = dedupeLimit(content.match(EMAIL_RE) ?? []);

  const tollFreeRaw = content.match(TOLL_FREE_RE) ?? [];
  const tollFree = dedupeLimit(
    tollFreeRaw.map((n) => n.replace(/\s+/g, " ").trim())
  );

  const tollFreeDigits = new Set(
    tollFree.map((n) => n.replace(/\D/g, ""))
  );

  const phonesRaw = (content.match(PHONE_RE) ?? []).filter((phone) => {
    const digits = phone.replace(/\D/g, "");
    if (tollFreeDigits.has(digits)) return false;
    if (digits.startsWith("1800") || digits.startsWith("1860")) return false;
    return !isLikelyFalsePositivePhone(phone);
  });

  const phones = dedupeLimit(
    phonesRaw.map((n) => n.replace(/\s+/g, " ").trim())
  );

  return { emails, phones, tollFree };
}

export function hasAnyContact(contact: ChatContactInfo): boolean {
  return (
    contact.emails.length > 0 ||
    contact.phones.length > 0 ||
    contact.tollFree.length > 0
  );
}

export async function extractOrgContactInfo(
  orgId: string
): Promise<ChatContactInfo> {
  const admin = createAdminClient();

  const { data: pages, error } = await admin
    .from("imported_pages")
    .select("title, url, markdown_content, import_jobs!inner(organization_id)")
    .eq("import_jobs.organization_id", orgId)
    .not("markdown_content", "is", null);

  if (error || !pages?.length) {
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
    phones: dedupeLimit(merged.phones),
    tollFree: dedupeLimit(merged.tollFree),
  };
}

function scoreContactPage(url: string, title: string | null): number {
  let score = 0;
  if (CONTACT_PAGE_RE.test(url)) score += 2;
  if (title && CONTACT_PAGE_RE.test(title)) score += 2;
  return score;
}
