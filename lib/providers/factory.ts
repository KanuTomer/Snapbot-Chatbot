import type { ApiProvider } from "@/types";

import { resolveApiKey } from "./resolver";

export type ProviderName = ApiProvider;

export async function getApiKeyForUser(
  userId: string | null | undefined,
  provider: ProviderName
): Promise<string> {
  return resolveApiKey(userId, provider);
}
