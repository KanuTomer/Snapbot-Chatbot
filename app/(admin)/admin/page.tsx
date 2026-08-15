import {
  BarChart3,
  Building2,
  CreditCard,
  MessageSquare,
  Users,
  Zap,
} from "lucide-react";

import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";

export default async function AdminDashboardPage() {
  const admin = createAdminClient();

  const [
    { count: userCount },
    { count: subCount },
    { count: orgCount },
    { data: usageRows },
  ] = await Promise.all([
    admin.from("profiles").select("*", { count: "exact", head: true }),
    admin
      .from("subscriptions")
      .select("*", { count: "exact", head: true })
      .in("status", ["active", "trialing"]),
    admin.from("organizations").select("*", { count: "exact", head: true }),
    admin.from("usage_tracking").select("messages_used, crawls_used, credits_used"),
  ]);

  const totalMessages =
    usageRows?.reduce((sum, r) => sum + (r.messages_used ?? 0), 0) ?? 0;
  const totalCrawls =
    usageRows?.reduce((sum, r) => sum + (r.crawls_used ?? 0), 0) ?? 0;
  const totalCredits =
    usageRows?.reduce((sum, r) => sum + Number(r.credits_used ?? 0), 0) ?? 0;

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Admin Dashboard"
        description="Platform overview and metrics"
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Users" value={userCount ?? 0} icon={Users} />
        <StatCard
          label="Active subscriptions"
          value={subCount ?? 0}
          icon={CreditCard}
        />
        <StatCard label="Chatbots" value={orgCount ?? 0} icon={Building2} />
        <StatCard
          label="Messages"
          value={totalMessages}
          description="All periods"
          icon={MessageSquare}
        />
        <StatCard
          label="Crawls"
          value={totalCrawls}
          description="All periods"
          icon={BarChart3}
        />
        <StatCard
          label="Credits used"
          value={Math.round(totalCredits)}
          icon={Zap}
        />
      </div>
    </FadeIn>
  );
}
