export type ParsedUserAgent = {
  browser: string;
  os: string;
  device: string;
};

export function parseUserAgent(ua: string | null | undefined): ParsedUserAgent {
  const value = (ua ?? "").trim();
  if (!value) {
    return { browser: "Unknown", os: "Unknown", device: "desktop" };
  }

  const device = /bot|crawl|spider/i.test(value)
    ? "bot"
    : /ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(value)
      ? "tablet"
      : /mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(value)
        ? "mobile"
        : "desktop";

  let os = "Unknown";
  if (/windows nt/i.test(value)) os = "Windows";
  else if (/android/i.test(value)) os = "Android";
  else if (/iphone|ipad|ipod/i.test(value)) os = "iOS";
  else if (/mac os x|macintosh/i.test(value)) os = "macOS";
  else if (/linux/i.test(value)) os = "Linux";
  else if (/cros/i.test(value)) os = "Chrome OS";

  let browser = "Unknown";
  if (/edg\//i.test(value)) browser = "Edge";
  else if (/opr\/|opera/i.test(value)) browser = "Opera";
  else if (/chrome\//i.test(value) && !/edg\//i.test(value)) browser = "Chrome";
  else if (/safari\//i.test(value) && !/chrome\//i.test(value)) browser = "Safari";
  else if (/firefox\//i.test(value)) browser = "Firefox";
  else if (/msie|trident/i.test(value)) browser = "IE";

  return { browser, os, device };
}
