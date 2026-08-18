export type LeadField =
  | "phone"
  | "email"
  | "name"
  | "company"
  | "budget"
  | "timeline"
  | "team_size"
  | "use_case"
  | "current_solution"
  | "demo";

export type ExtractedField = {
  field: LeadField;
  value: string;
  confidence: number;
};

export type ExtractionResult = {
  fields: ExtractedField[];
  byField: Partial<Record<LeadField, ExtractedField>>;
};

const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_REGEX =
  /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d[\d\s().-]{6,}\d/;
const BARE_PHONE_REGEX = /(?:^|\D)([6-9]\d{9}|\d{10,12})(?:\D|$)/;

function clean(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized.length > 0 ? normalized : null;
}

function push(
  fields: ExtractedField[],
  field: LeadField,
  value: string | null,
  confidence: number
) {
  const v = clean(value);
  if (!v) return;
  fields.push({ field, value: v, confidence });
}

function extractPhone(text: string): ExtractedField | null {
  const labeled = text.match(
    /(?:whatsapp|mobile|phone|number|call me(?:\s+on)?|mera number)[:\s-]*(?:\+?\d[\d\s().-]{7,}\d)/i
  );
  if (labeled) {
    const digits = labeled[0].match(PHONE_REGEX);
    if (digits?.[0]) {
      return {
        field: "phone",
        value: digits[0].replace(/[^\d+]/g, ""),
        confidence: 0.95,
      };
    }
  }

  const bare = text.match(BARE_PHONE_REGEX);
  if (bare?.[1]) {
    const onlyDigits = bare[1];
    // Avoid treating years / short codes as phones
    if (onlyDigits.length >= 10) {
      return { field: "phone", value: onlyDigits, confidence: 0.9 };
    }
  }

  const generic = text.match(PHONE_REGEX);
  if (generic?.[0] && generic[0].replace(/\D/g, "").length >= 10) {
    return {
      field: "phone",
      value: generic[0].replace(/[^\d+]/g, ""),
      confidence: 0.85,
    };
  }

  return null;
}

function extractEmail(text: string): ExtractedField | null {
  const match = text.match(EMAIL_REGEX);
  if (!match?.[0]) return null;
  return { field: "email", value: match[0], confidence: 0.98 };
}

function extractName(text: string): ExtractedField | null {
  const patterns = [
    /(?:my name is|i am|i'm|this is|naam(?:\s+hai)?)\s+([A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F .'-]{1,40})/i,
    /^([A-Za-z\u0900-\u097F]{2,30})\s+here\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const value = clean(match[1].replace(/[.,!?].*$/, ""));
      if (value && !/\d/.test(value)) {
        return { field: "name", value, confidence: 0.85 };
      }
    }
  }
  return null;
}

function extractCompany(text: string): ExtractedField | null {
  const patterns = [
    /(?:our|my|the)\s+company\s+is\s+([A-Za-z0-9\u0900-\u097F][A-Za-z0-9\u0900-\u097F &.'-]{1,60}?)(?=\s+(?:and|we|please)\b|[.,!?]|$)/i,
    /(?:i(?:'m| am)?\s+from|working at|we are(?:\s+a)?|company\s+is|from)\s+([A-Za-z0-9\u0900-\u097F][A-Za-z0-9\u0900-\u097F &.'-]{1,60})/i,
    /(?:startup|company)\s+(?:called|named)\s+([A-Za-z0-9\u0900-\u097F][A-Za-z0-9\u0900-\u097F &.'-]{1,60})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const value = clean(match[1].replace(/[.,!?].*$/, ""));
      if (value && value.length >= 2) {
        return { field: "company", value, confidence: 0.8 };
      }
    }
  }
  return null;
}

function extractBudget(text: string): ExtractedField | null {
  const match = text.match(
    /(?:budget(?:\s+is)?|around|about|approx(?:imately)?)\s*[:\-]?\s*([₹$]?\s?\d[\d,]*(?:\s*(?:k|lakh|lac|cr|million))?)/i
  );
  if (match?.[1]) {
    return { field: "budget", value: clean(match[1])!, confidence: 0.75 };
  }
  return null;
}

function extractTimeline(text: string): ExtractedField | null {
  const match = text.match(
    /(?:timeline|go live|launch|need(?:\s+it)?(?:\s+by)?|within)\s*[:\-]?\s*([A-Za-z0-9\u0900-\u097F][A-Za-z0-9\u0900-\u097F\s,-]{2,40})/i
  );
  if (match?.[1]) {
    return {
      field: "timeline",
      value: clean(match[1].replace(/[.?].*$/, ""))!,
      confidence: 0.7,
    };
  }
  return null;
}

function extractTeamSize(text: string): ExtractedField | null {
  const correction = text.match(
    /\b(?:correction|corrected|actually)\b[\s,:-]*(?:it\s+is\s+)?(\d{1,5}\+?|\d{1,5}\s*-\s*\d{1,5})\s*,?\s*(?:not|instead of|rather than)\s*\d{1,5}\b/i
  );
  if (correction?.[1] && /\b(?:team|hiring|hires|headcount|volume|people|users)\b/i.test(text)) {
    return { field: "team_size", value: clean(correction[1])!, confidence: 0.95 };
  }

  const plannedHires = text.match(
    /\b(?:planning|plan(?:ning)?\s+for|expect(?:ing)?|aim(?:ing)?\s+for)\s+(?:to\s+)?(?:hire\s+)?(\d{1,5}\+?|\d{1,5}\s*-\s*\d{1,5})\s+hires?\b/i
  );
  if (plannedHires?.[1]) {
    return { field: "team_size", value: clean(plannedHires[1])!, confidence: 0.9 };
  }

  const match = text.match(
    /(?:team(?:\s+size)?|we are|about|need|hiring|hires?|headcount|volume)\s*(?:is|are|of|for)?\s*[:\-]?\s*(\d{1,5}\+?|\d{1,5}\s*-\s*\d{1,5})\s*(?:people|users|members|seats|hires?)?/i
  );
  if (match?.[1]) {
    return { field: "team_size", value: clean(match[1])!, confidence: 0.75 };
  }
  return null;
}

/**
 * Deterministic entity extraction with confidence scores.
 */
export function extractLeadEntities(text: string): ExtractionResult {
  const fields: ExtractedField[] = [];
  const phone = extractPhone(text);
  const email = extractEmail(text);
  const name = extractName(text);
  const company = extractCompany(text);
  const budget = extractBudget(text);
  const timeline = extractTimeline(text);
  const teamSize = extractTeamSize(text);

  if (phone) fields.push(phone);
  if (email) fields.push(email);
  if (name) fields.push(name);
  if (company) fields.push(company);
  if (budget) fields.push(budget);
  if (timeline) fields.push(timeline);
  if (teamSize) fields.push(teamSize);

  // Pending-field-only bare company/name when message is short and non-question
  if (!company && !name && !phone && !email) {
    const trimmed = text.trim();
    if (
      trimmed.length >= 2 &&
      trimmed.length <= 60 &&
      !/[?]/.test(trimmed) &&
      !/\b(what|how|why|price|pricing|tell|can you)\b/i.test(trimmed) &&
      /^[A-Za-z0-9\u0900-\u097F][A-Za-z0-9\u0900-\u097F &.'-]*$/.test(trimmed)
    ) {
      // Low confidence; only applied when pending field matches later
      push(fields, "company", trimmed, 0.45);
      push(fields, "name", trimmed, 0.4);
    }
  }

  const byField: Partial<Record<LeadField, ExtractedField>> = {};
  for (const item of fields) {
    const existing = byField[item.field];
    if (!existing || item.confidence > existing.confidence) {
      byField[item.field] = item;
    }
  }

  return { fields: Object.values(byField), byField };
}

export function hasAnyExtracted(result: ExtractionResult): boolean {
  return result.fields.length > 0;
}
