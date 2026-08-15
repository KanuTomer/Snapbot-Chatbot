import Link from "next/link";
import Script from "next/script";

import { createClient } from "@/lib/supabase/server";
import {
  getSubscription,
  getUsageForPeriod,
  getUsagePeriodForUser,
  isSubscriptionActive,
} from "@/lib/billing/usage";
import { CREDIT_PACKS } from "@/lib/billing/constants";
import { formatBillingPeriodRange } from "@/lib/billing/period";
import { buildPlanFeatures, formatInr } from "@/lib/billing/display";
import { getSubscriptionDateInfo } from "@/lib/billing/subscription-dates";
import {
  getCreditBreakdownForCurrentPeriod,
  getCreditLedgerForCurrentPeriod,
} from "@/lib/billing/usage-breakdown";
import { getSupportEmail } from "@/lib/system/support-email";
import { AutoRenewToggle } from "@/components/billing/auto-renew-toggle";
import { RenewPlanButton } from "@/components/billing/renew-plan-button";
import { SubscriptionDateDisplay } from "@/components/billing/subscription-date-display";
import {
  CreditBreakdownTable,
  CreditLedger,
} from "@/components/billing/credit-ledger";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/section";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PlanCard, CreditPackButton } from "@/components/billing/upgrade-modal";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Calendar, CreditCard, Zap } from "lucide-react";

type BillingPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function BillingPage({ searchParams }: BillingPageProps) {
  const { error: queryError } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const sub = await getSubscription(user.id);
  const period = await getUsagePeriodForUser(user.id);
  const usage = await getUsageForPeriod(user.id, period);
  const plan = sub?.plan;

  const [creditBreakdown, creditLedger, supportEmail] = await Promise.all([
    getCreditBreakdownForCurrentPeriod(user.id),
    getCreditLedgerForCurrentPeriod(user.id),
    getSupportEmail(),
  ]);

  const { data: invoices } = await supabase
    .from("invoices")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  const { data: allPlans } = await supabase
    .from("plans")
    .select("*")
    .eq("active", true)
    .neq("slug", "free_trial")
    .order("price_inr", { ascending: true });

  const trialDaysLeft =
    sub?.trial_ends_at && sub.status === "trialing"
      ? Math.max(
          0,
          Math.ceil(
            (new Date(sub.trial_ends_at).getTime() - new Date().getTime()) /
              86400000
          )
        )
      : null;

  const creditsMax = plan?.credits_monthly ?? 0;
  const creditsRemaining = Number(sub?.credits_remaining ?? 0);
  const creditsPct =
    creditsMax > 0 ? Math.min(100, (creditsRemaining / creditsMax) * 100) : 0;

  const periodLabel = formatBillingPeriodRange(sub, plan);
  const isActive = sub ? isSubscriptionActive(sub) : false;
  const billingDateInfo = getSubscriptionDateInfo(sub);

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <FadeIn className="space-y-6">
        <PageHeader
          title="Billing"
          description="Manage your plan, usage, and payments"
        />

        {queryError === "suspended" && (
          <Alert variant="destructive">
            <AlertDescription>
              Your account has been suspended.{" "}
              <a
                href={`mailto:${supportEmail}`}
                className="font-medium underline underline-offset-4"
              >
                Contact support
              </a>{" "}
              to restore access.
            </AlertDescription>
          </Alert>
        )}

        {sub?.status === "past_due" && (
          <Alert variant="destructive">
            <AlertDescription>
              Payment failed. Update your payment method or retry checkout before{" "}
              {sub.grace_ends_at
                ? new Date(sub.grace_ends_at).toLocaleDateString()
                : "the grace period ends"}{" "}
              to avoid losing access.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Current plan"
            value={plan?.name ?? "—"}
            description={
              sub && isActive ? sub.status : "inactive"
            }
            icon={CreditCard}
          />
          <StatCard
            label="Credits remaining"
            value={creditsRemaining.toFixed(0)}
            description={`of ${creditsMax} monthly`}
            icon={Zap}
            progress={creditsPct}
          />
          <StatCard
            label="Billing period"
            value={trialDaysLeft !== null ? `${trialDaysLeft}d trial` : "Active"}
            description={periodLabel}
            icon={Calendar}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Current plan
                {plan?.allow_custom_api && (
                  <Badge variant="outline">BYOK</Badge>
                )}
                {plan?.allow_managed_api && !plan?.allow_custom_api && (
                  <Badge variant="outline">Managed</Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-2xl font-semibold">{plan?.name ?? "—"}</p>
              {billingDateInfo ? (
                <SubscriptionDateDisplay info={billingDateInfo} />
              ) : sub?.status === "active" ? (
                <p className="text-sm text-muted-foreground">
                  Billing date unavailable — contact support if you recently upgraded.
                </p>
              ) : null}
              <p className="text-sm text-muted-foreground">
                Status:{" "}
                <Badge variant="secondary">
                  {sub && isActive ? sub.status : "inactive"}
                </Badge>
              </p>
              {trialDaysLeft !== null && (
                <p className="text-sm text-amber-600">
                  {trialDaysLeft} day{trialDaysLeft !== 1 ? "s" : ""} remaining
                </p>
              )}
              {plan?.allow_custom_api && (
                <Link
                  href="/settings/api-keys"
                  className="text-sm text-primary underline-offset-4 hover:underline"
                >
                  Manage API keys →
                </Link>
              )}
              {sub && (
                <AutoRenewToggle
                  enabled={sub.auto_renew}
                  hasRazorpaySubscription={Boolean(sub.razorpay_subscription_id)}
                />
              )}
              {sub &&
                plan &&
                isActive &&
                !sub.razorpay_subscription_id &&
                plan.slug !== "free_trial" && (
                  <RenewPlanButton planSlug={plan.slug} planName={plan.name} />
                )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Credits</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-2xl font-semibold">
                {creditsRemaining.toFixed(0)}{" "}
                <span className="text-base font-normal text-muted-foreground">
                  / {creditsMax} monthly
                </span>
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${creditsPct}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {CREDIT_PACKS.map((pack) => (
                  <CreditPackButton
                    key={pack.slug}
                    packSlug={pack.slug}
                    label={`+${pack.credits} (${formatInr(pack.priceInr)})`}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {plan && usage && (
          <Section title="Usage this period" description={periodLabel}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <UsageMeter label="Messages" used={usage.messages_used} max={plan.max_messages} />
              <UsageMeter label="Crawls" used={usage.crawls_used} max={plan.max_websites} />
              <UsageMeter label="Resyncs" used={usage.resyncs_used} max={plan.max_resyncs} />
              <UsageMeter label="Pages indexed" used={usage.pages_indexed} max={plan.max_pages} />
              <UsageMeter label="FAQ generations" used={usage.faq_generations_used} max={plan.max_faq_generations} />
              <UsageMeter label="Credits used" used={Number(usage.credits_used)} max={plan.credits_monthly} />
            </div>
          </Section>
        )}

        <Section title="Credits by feature" description={periodLabel}>
          <CreditBreakdownTable items={creditBreakdown} />
        </Section>

        <Section title="Credit activity">
          <CreditLedger entries={creditLedger} />
        </Section>

        <Section title="Available plans">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(allPlans ?? []).map((p) => (
              <PlanCard
                key={p.id}
                slug={p.slug}
                name={p.name}
                priceInr={p.price_inr}
                current={plan?.slug === p.slug}
                features={buildPlanFeatures(p)}
              />
            ))}
          </div>
        </Section>

        {(invoices?.length ?? 0) > 0 && (
          <Section title="Invoices">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices!.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>{inv.description ?? "Payment"}</TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatInr(inv.amount_inr)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant="secondary">{inv.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Section>
        )}
      </FadeIn>
    </>
  );
}

function UsageMeter({
  label,
  used,
  max,
}: {
  label: string;
  used: number;
  max: number;
}) {
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between">
        <span className="text-muted-foreground">{label}</span>
        <span>
          {used.toLocaleString()} / {max.toLocaleString()}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
