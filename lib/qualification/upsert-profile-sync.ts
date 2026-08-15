import {
  extractLeadEntities,
  hasAnyExtracted,
} from "@/lib/qualification/extract";
import {
  hasParsedContact,
  parseContactReply,
} from "@/lib/qualification/parse-contact-reply";

/**
 * Sync profile fill from visitor reply.
 * Prefer mergeExtractedFields in orchestrator; this remains for history/schedule hooks.
 */
export async function upsertProfileFromReply(input: {
  orgId: string;
  visitorId?: string | null;
  text: string;
}): Promise<void> {
  if (!input.visitorId) return;

  // Prefer new extractor; fall back to legacy parser compatibility
  const extracted = extractLeadEntities(input.text);
  if (!hasAnyExtracted(extracted)) {
    const legacy = parseContactReply(input.text);
    if (!hasParsedContact(legacy)) return;
  }

  const { mergeExtractedFields } = await import(
    "@/lib/qualification/conversation-state"
  );

  await mergeExtractedFields({
    orgId: input.orgId,
    visitorId: input.visitorId,
    extracted: extracted.fields.filter((f) =>
      ["name", "email", "phone", "company"].includes(f.field)
    ),
  });
}
