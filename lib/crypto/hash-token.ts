import { createHash, randomBytes } from "crypto";

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateApiToken(): string {
  return `sbt_${randomBytes(24).toString("hex")}`;
}
