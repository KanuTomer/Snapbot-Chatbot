export type ContactChannelPreference = "unknown" | "allowed" | "declined";

/**
 * Explicit contact consent is lead state, not ordinary chat memory. It may be
 * carried to a future widget session for the same visitor, while chat turns
 * themselves remain session-scoped.
 */
export type ContactPreference = {
  email: ContactChannelPreference;
  phone: ContactChannelPreference;
  whatsapp: ContactChannelPreference;
  noContact: boolean;
};

export const DEFAULT_CONTACT_PREFERENCE: ContactPreference = {
  email: "unknown",
  phone: "unknown",
  whatsapp: "unknown",
  noContact: false,
};

function channel(value: unknown): ContactChannelPreference {
  return value === "allowed" || value === "declined" ? value : "unknown";
}

export function parseContactPreference(value: unknown): ContactPreference {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...DEFAULT_CONTACT_PREFERENCE };
  }
  const preference = value as Record<string, unknown>;
  return {
    email: channel(preference.email),
    phone: channel(preference.phone),
    whatsapp: channel(preference.whatsapp),
    noContact: preference.noContact === true,
  };
}

/**
 * Conservative, deterministic consent extraction. Ambiguous wording never
 * changes consent, and an explicit decline remains in force until the visitor
 * explicitly re-enables a channel.
 */
export function detectContactPreference(
  text: string,
  existing: ContactPreference = DEFAULT_CONTACT_PREFERENCE
): ContactPreference {
  const lower = text.toLowerCase();
  const next = { ...existing };

  const noContact = /\b(?:do not|don't|dont|never)\s+(?:contact|reach|call|message)\s+me\b|\bno\s+contact\b/.test(
    lower
  );
  if (noContact) {
    return { email: "declined", phone: "declined", whatsapp: "declined", noContact: true };
  }

  const emailOnly = /\b(?:email|e-mail)\s+only\b|\bonly\s+(?:email|e-mail)\b/.test(lower);
  if (emailOnly) {
    next.email = "allowed";
    next.phone = "declined";
    next.whatsapp = "declined";
    next.noContact = false;
    return next;
  }

  if (/\b(?:do not|don't|dont|no)\s+(?:call|phone|mobile)\b|\bno\s+phone\b/.test(lower)) {
    next.phone = "declined";
  }
  if (/\b(?:do not|don't|dont|no)\s+(?:whatsapp|what'?sapp)\b/.test(lower)) {
    next.whatsapp = "declined";
  }
  if (/\b(?:do not|don't|dont|no)\s+(?:email|e-mail)\b/.test(lower)) {
    next.email = "declined";
  }

  const explicitEmailAllow = /\b(?:email|e-mail)\s+(?:is fine|works|is okay|is ok)|\byou can email me\b/.test(lower);
  const explicitPhoneAllow = /\b(?:call|phone|mobile)\s+(?:is fine|works|is okay|is ok)|\byou can call me\b/.test(lower);
  const explicitWhatsappAllow = /\b(?:whatsapp|what'?sapp)\s+(?:is fine|works|is okay|is ok)|\byou can (?:whatsapp|what'?sapp) me\b/.test(lower);
  if (explicitEmailAllow) {
    next.email = "allowed";
    next.noContact = false;
  }
  if (explicitPhoneAllow) {
    next.phone = "allowed";
    next.noContact = false;
  }
  if (explicitWhatsappAllow) {
    next.whatsapp = "allowed";
    next.noContact = false;
  }
  return next;
}

export function isPhoneContactAllowed(preference?: ContactPreference | null): boolean {
  return !preference?.noContact && preference?.phone !== "declined" && preference?.whatsapp !== "declined";
}

export function isEmailContactAllowed(preference?: ContactPreference | null): boolean {
  return !preference?.noContact && preference?.email !== "declined";
}
