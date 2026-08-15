import { getSupportEmail } from "@/lib/system/support-email";
import type { ContactFormValues } from "@/lib/validations/contact";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendContactEmail(
  data: Pick<
    ContactFormValues,
    "name" | "email" | "phone" | "subject" | "message"
  >
): Promise<{ ok: boolean; devMode?: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "SnapBot <onboarding@resend.dev>";
  const supportEmail = await getSupportEmail();

  const subjectLine =
    data.subject?.trim() || "General inquiry";
  const safeName = escapeHtml(data.name);
  const safeEmail = escapeHtml(data.email);
  const phoneLine = data.phone?.trim();
  const safePhone = phoneLine ? escapeHtml(phoneLine) : null;
  const safeSubject = escapeHtml(subjectLine);
  const safeMessage = escapeHtml(data.message).replace(/\n/g, "<br>");

  if (!apiKey) {
    console.warn(
      `[contact] RESEND_API_KEY not set. Message from ${data.email}: ${data.message}`
    );
    return { ok: true, devMode: true };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [supportEmail],
      reply_to: data.email,
      subject: `[SnapBot Contact] ${subjectLine}`,
      html: `
        <h2>New contact form submission</h2>
        <p><strong>Name:</strong> ${safeName}</p>
        <p><strong>Email:</strong> ${safeEmail}</p>
        ${safePhone ? `<p><strong>Phone:</strong> ${safePhone}</p>` : ""}
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <hr style="border:none;border-top:1px solid #e5e5e5;margin:16px 0" />
        <p style="white-space:pre-wrap">${safeMessage}</p>
      `,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    return { ok: false, error: body || "Failed to send email" };
  }

  return { ok: true };
}
