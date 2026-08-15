import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";

const DEFAULT_REGION: CountryCode = "IN";

/**
 * Normalize a phone string to E.164 for WhatsApp wa.me links.
 * Returns null if the number cannot be parsed.
 */
export function toE164(
  raw: string,
  defaultRegion: CountryCode = DEFAULT_REGION
): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  try {
    const parsed =
      parsePhoneNumberFromString(cleaned, defaultRegion) ??
      parsePhoneNumberFromString(cleaned);
    if (!parsed || !parsed.isValid()) {
      // Accept plausible IN 10-digit mobiles even if lib is strict
      const digits = cleaned.replace(/\D/g, "");
      if (digits.length === 10 && /^[6-9]/.test(digits)) {
        return `+91${digits}`;
      }
      if (digits.length >= 11 && digits.length <= 15) {
        return `+${digits}`;
      }
      return null;
    }
    return parsed.format("E.164");
  } catch {
    return null;
  }
}
