import { createHmac, hkdfSync } from "node:crypto";

import { getClientIp } from "@/lib/api/programmatic-auth";

function identityKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ENCRYPTION_SECRET must be configured with at least 32 characters");
  }
  return Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(secret, "utf8"),
      Buffer.from("snapbot-chat-rate-limit-v1", "utf8"),
      Buffer.from("identity-hmac", "utf8"),
      32
    )
  );
}

export function hashChatRequestIdentity(
  kind: "ip" | "session",
  value: string
): string {
  return createHmac("sha256", identityKey())
    .update(`${kind}:${value}`)
    .digest("hex");
}

export function chatRequestIpHash(request: Request): string {
  return hashChatRequestIdentity("ip", getClientIp(request));
}
