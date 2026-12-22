/**
 * Sends one email through Resend. It needs RESEND_API_KEY and EMAIL_FROM (an
 * address on a domain verified in Resend). Without them nothing is sent and
 * `skipped` is true, so callers never fail because email isn't set up.
 */
export type SendEmailResult = { ok: boolean; skipped?: boolean; error?: string };

export function emailIsConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendEmail(message: {
  to: string[];
  subject: string;
  html: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const to = [...new Set(message.to.map((email) => email.trim()).filter(Boolean))];
  if (!apiKey || !from || to.length === 0) {
    return { ok: false, skipped: true, error: "Email is not configured" };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject: message.subject, html: message.html }),
  });
  if (!response.ok) {
    return { ok: false, error: `Resend API returned ${response.status}` };
  }
  return { ok: true };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
