import { getSupportEmail } from "@/lib/system/support-email";

export async function sendInviteEmail(
  to: string,
  orgName: string,
  inviteUrl: string
): Promise<{ ok: boolean; devMode?: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "SnapBot <onboarding@resend.dev>";
  const supportEmail = await getSupportEmail();

  if (!apiKey) {
    console.warn(
      `[team-invite] RESEND_API_KEY not set. Invite link for ${to}: ${inviteUrl}`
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
      to: [to],
      subject: `You're invited to join ${orgName} on SnapBot`,
      html: `
        <p>You have been invited to join <strong>${orgName}</strong> on SnapBot.</p>
        <p><a href="${inviteUrl}">Accept invitation</a></p>
        <p>This link expires in 7 days.</p>
        <p style="color:#666;font-size:12px;margin-top:16px">Questions? Contact ${supportEmail}</p>
      `,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    return { ok: false, error: body || "Failed to send email" };
  }

  return { ok: true };
}
