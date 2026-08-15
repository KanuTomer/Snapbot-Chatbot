import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { createClient } from "@/lib/supabase/server";
import { getSubscription, isSubscriptionActive } from "@/lib/billing/usage";
import { getSupportEmail } from "@/lib/system/support-email";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, sub, supportEmail] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle(),
    getSubscription(user.id),
    getSupportEmail(),
  ]);

  const showApiKeys = Boolean(sub?.plan.allow_custom_api);
  const showApiAccess = Boolean(sub?.plan.allow_api_access);
  const billingAlert =
    sub?.status === "past_due"
      ? {
          type: "past_due" as const,
          graceEndsAt: sub.grace_ends_at,
        }
      : sub && !isSubscriptionActive(sub) && sub.status === "expired"
        ? { type: "expired" as const }
        : null;

  return (
    <DashboardShell
      userEmail={user.email ?? ""}
      userName={profile?.full_name}
      showApiKeys={showApiKeys}
      showApiAccess={showApiAccess}
      billingAlert={billingAlert}
      supportEmail={supportEmail}
    >
      {children}
    </DashboardShell>
  );
}
