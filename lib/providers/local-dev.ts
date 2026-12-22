import { readFileSync } from "node:fs";

/**
 * Local development only. `next dev` runs against the shared Supabase project
 * without ENCRYPTION_SECRET, so it cannot decrypt stored provider keys and
 * must not write new ones. These overrides let it call Vertex AI from a
 * service-account file and pick a chat model instead. Both are ignored
 * outside `next dev`.
 */
function isLocalDev(): boolean {
  return process.env.NODE_ENV === "development";
}

/** Contents of LOCAL_VERTEX_CREDENTIALS_FILE, or null when not overriding. */
export function localGeminiCredential(): string | null {
  const file = process.env.LOCAL_VERTEX_CREDENTIALS_FILE?.trim();
  if (!isLocalDev() || !file) return null;
  return readFileSync(file, "utf8");
}

/** LOCAL_CHAT_MODEL, or null when not overriding. */
export function localChatModel(): string | null {
  const model = process.env.LOCAL_CHAT_MODEL?.trim();
  return isLocalDev() && model ? model : null;
}
