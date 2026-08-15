import { createAdminClient } from "@/lib/supabase/admin";
import { PlanManageCard } from "@/components/admin/plan-manage-card";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { SyncRazorpayPlansButton } from "@/components/admin/sync-razorpay-plans-button";
import type { Plan } from "@/types";

export default async function AdminPlansPage() {
  const admin = createAdminClient();
  const { data: plans } = await admin
    .from("plans")
    .select("*")
    .order("price_inr", { ascending: true });

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Plans"
        description="Edit limits, pricing, and availability for each subscription tier"
        actions={<SyncRazorpayPlansButton />}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {(plans ?? []).map((plan) => (
          <PlanManageCard key={plan.id} plan={plan as Plan} />
        ))}
      </div>
    </FadeIn>
  );
}
