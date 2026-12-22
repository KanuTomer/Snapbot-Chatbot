import { randomBytes } from "crypto";

/** A new public Site ID (the widget key in the install code). */
export function newSiteId(): string {
  return `wk_${randomBytes(24).toString("hex")}`;
}
