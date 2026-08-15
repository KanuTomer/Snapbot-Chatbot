"use client";

import Link from "next/link";
import Script from "next/script";
import {
  Building2,
  CheckCircle2,
  Cloud,
  Key,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import {
  buildPlanFeatures,
  formatInr,
  formatPlanPrice,
  planBadge,
} from "@/lib/billing/display";
import { usePlanCheckout } from "@/components/billing/use-plan-checkout";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Plan } from "@/types";

type PricingSectionProps = {
  plans: Plan[];
  isLoggedIn: boolean;
  currentPlanSlug?: string | null;
};

const POPULAR_SLUG = "growth_managed";

export function PricingSection({
  plans,
  isLoggedIn,
  currentPlanSlug,
}: PricingSectionProps) {
  const freeTrial = plans.find((p) => p.slug === "free_trial");
  const byokPlans = plans.filter(
    (p) => p.allow_custom_api && !p.allow_managed_api
  );
  const managedPlans = plans.filter(
    (p) => p.allow_managed_api && !p.allow_custom_api && p.slug !== "agency"
  );
  const agencyPlan = plans.find((p) => p.slug === "agency");
  const hasPaidGroups = managedPlans.length > 0 || byokPlans.length > 0;

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="lazyOnload"
      />
      <section
        id="pricing"
        className="border-t bg-gradient-to-b from-muted/30 via-background to-muted/20 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-12">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
              Transparent,{" "}
              <span className="gradient-text">Scalable Pricing</span>
            </h2>
            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
              Start with a free trial. Upgrade anytime — BYOK or fully managed.
            </p>
          </div>

          {freeTrial && (
            <TrialBanner
              plan={freeTrial}
              isLoggedIn={isLoggedIn}
              currentPlanSlug={currentPlanSlug}
            />
          )}

          {hasPaidGroups && (
            <div
              className={cn(
                "mt-10 grid gap-10",
                managedPlans.length > 0 &&
                  byokPlans.length > 0 &&
                  "xl:grid-cols-2 xl:gap-10"
              )}
            >
              {managedPlans.length > 0 && (
                <PlanGroup
                  title="Managed Plans"
                  subtitle="We handle AI — no API keys needed"
                  icon={Cloud}
                >
                  {managedPlans.map((plan) => (
                    <PricingCard
                      key={plan.id}
                      plan={plan}
                      isLoggedIn={isLoggedIn}
                      currentPlanSlug={currentPlanSlug}
                      popular={plan.slug === POPULAR_SLUG}
                    />
                  ))}
                </PlanGroup>
              )}

              {byokPlans.length > 0 && (
                <PlanGroup
                  title="BYOK Plans"
                  subtitle="Use your own Gemini API keys"
                  icon={Key}
                >
                  {byokPlans.map((plan) => (
                    <PricingCard
                      key={plan.id}
                      plan={plan}
                      isLoggedIn={isLoggedIn}
                      currentPlanSlug={currentPlanSlug}
                    />
                  ))}
                </PlanGroup>
              )}
            </div>
          )}

          {agencyPlan && (
            <div className="mt-10 sm:mt-12">
              <AgencyPricingCard
                plan={agencyPlan}
                isLoggedIn={isLoggedIn}
                currentPlanSlug={currentPlanSlug}
              />
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function PlanGroup({
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <div className="mb-5 flex items-start gap-3 sm:mb-6">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Icon className="size-5 text-primary" aria-hidden />
        </div>
        <div>
          <h3 className="text-lg font-semibold tracking-tight sm:text-xl">
            {title}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <div className="grid flex-1 gap-5 sm:grid-cols-2 xl:grid-cols-1">
        {children}
      </div>
    </div>
  );
}

function TrialBanner({
  plan,
  isLoggedIn,
  currentPlanSlug,
}: {
  plan: Plan;
  isLoggedIn: boolean;
  currentPlanSlug?: string | null;
}) {
  const { checkout, loading } = usePlanCheckout();
  const isCurrent = currentPlanSlug === plan.slug;
  const features = buildPlanFeatures(plan).slice(0, 4);

  return (
    <div className="card-interactive relative overflow-hidden rounded-2xl border border-primary/30 bg-card/80 p-5 backdrop-blur-sm sm:p-6">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-primary/5 via-transparent to-primary/5"
        aria-hidden
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Sparkles className="size-6 text-primary" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-primary">{plan.name}</h3>
              <Badge variant="secondary" className="text-xs">
                No credit card
              </Badge>
            </div>
            <p className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {formatPlanPrice(plan)}
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              {features.map((feature) => (
                <li key={feature} className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="w-full shrink-0 sm:w-auto sm:min-w-[180px]">
          <PlanCta
            plan={plan}
            isLoggedIn={isLoggedIn}
            isCurrent={isCurrent}
            isFreeTrial
            loading={loading}
            onCheckout={() => checkout({ planSlug: plan.slug })}
            highlighted
          />
        </div>
      </div>
    </div>
  );
}

type PricingCardProps = {
  plan: Plan;
  isLoggedIn: boolean;
  currentPlanSlug?: string | null;
  popular?: boolean;
};

function PricingCard({
  plan,
  isLoggedIn,
  currentPlanSlug,
  popular,
}: PricingCardProps) {
  const { checkout, loading } = usePlanCheckout();
  const isCurrent = currentPlanSlug === plan.slug;
  const badge = planBadge(plan);
  const features = buildPlanFeatures(plan);

  return (
    <div
      className={cn(
        "relative h-full",
        popular && "xl:z-10 xl:scale-[1.02]"
      )}
    >
      <div
        className={cn(
          "card-interactive relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card/80 p-5 backdrop-blur-sm sm:p-6",
          popular
            ? "border-primary ring-1 ring-primary/20 purple-glow-sm"
            : "border-border/80"
        )}
      >
        {popular && (
          <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground shadow-sm">
            Most Popular
          </span>
        )}

        <div className="flex flex-1 flex-col">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3
              className={cn(
                "text-base font-bold sm:text-lg",
                popular ? "text-primary" : "text-foreground"
              )}
            >
              {plan.name}
            </h3>
            {badge && <PlanTypeBadge type={badge} />}
          </div>

          <PlanPrice plan={plan} />

          <ul className="mt-5 flex-1 space-y-2.5 border-t border-border/60 pt-4 text-sm text-muted-foreground">
            {features.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6">
          <PlanCta
            plan={plan}
            isLoggedIn={isLoggedIn}
            isCurrent={isCurrent}
            isFreeTrial={false}
            loading={loading}
            onCheckout={() => checkout({ planSlug: plan.slug })}
            popular={popular}
          />
        </div>
      </div>
    </div>
  );
}

function AgencyPricingCard({
  plan,
  isLoggedIn,
  currentPlanSlug,
}: {
  plan: Plan;
  isLoggedIn: boolean;
  currentPlanSlug?: string | null;
}) {
  const { checkout, loading } = usePlanCheckout();
  const isCurrent = currentPlanSlug === plan.slug;
  const features = buildPlanFeatures(plan);

  return (
    <div className="card-interactive overflow-hidden rounded-2xl border border-border/80 border-t-4 border-t-primary bg-card/80 backdrop-blur-sm">
      <div className="flex flex-col gap-6 p-5 sm:p-6 md:flex-row md:items-stretch md:gap-8 md:p-8">
        <div className="min-w-0 flex-1">
          <div className="mb-4 flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <Building2 className="size-5 text-primary" aria-hidden />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold">{plan.name}</h3>
                <PlanTypeBadge type="Agency" />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                For agencies and teams that need API access, white-label, and
                higher limits.
              </p>
            </div>
          </div>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {features.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2 text-sm text-muted-foreground"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col justify-center gap-4 border-t border-border/60 pt-5 md:w-[200px] md:shrink-0 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <PlanPrice plan={plan} large />
          <PlanCta
            plan={plan}
            isLoggedIn={isLoggedIn}
            isCurrent={isCurrent}
            isFreeTrial={false}
            loading={loading}
            onCheckout={() => checkout({ planSlug: plan.slug })}
            popular
          />
        </div>
      </div>
    </div>
  );
}

function PlanTypeBadge({
  type,
}: {
  type: "BYOK" | "Managed" | "Agency";
}) {
  if (type === "Managed") {
    return (
      <Badge className="border-primary/20 bg-primary/10 text-primary hover:bg-primary/10">
        Managed
      </Badge>
    );
  }
  if (type === "Agency") {
    return (
      <Badge className="border-primary/30 bg-primary/15 text-primary hover:bg-primary/15">
        Agency
      </Badge>
    );
  }
  return <Badge variant="outline">BYOK</Badge>;
}

function PlanPrice({ plan, large }: { plan: Plan; large?: boolean }) {
  const isFreeTrial = plan.slug === "free_trial";

  if (isFreeTrial) {
    return (
      <p
        className={cn(
          "font-extrabold tracking-tight",
          large ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl"
        )}
      >
        {formatPlanPrice(plan)}
      </p>
    );
  }

  return (
    <div className="flex items-baseline gap-1">
      <span
        className={cn(
          "font-extrabold tracking-tight",
          large ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl"
        )}
      >
        {formatInr(plan.price_inr)}
      </span>
      <span className="text-sm font-medium text-muted-foreground">/mo</span>
    </div>
  );
}

type PlanCtaProps = {
  plan: Plan;
  isLoggedIn: boolean;
  isCurrent: boolean;
  isFreeTrial: boolean;
  loading: boolean;
  onCheckout: () => void;
  popular?: boolean;
  highlighted?: boolean;
};

function PlanCta({
  isLoggedIn,
  isCurrent,
  isFreeTrial,
  loading,
  onCheckout,
  popular,
  highlighted,
}: PlanCtaProps) {
  if (isCurrent) {
    return (
      <Button disabled className="w-full">
        Current plan
      </Button>
    );
  }

  if (isFreeTrial) {
    if (isLoggedIn) {
      return (
        <Link
          href="/billing"
          className={buttonVariants({
            variant: highlighted ? "default" : "outline",
            className: "w-full",
          })}
        >
          View billing
        </Link>
      );
    }
    return (
      <Link
        href="/register"
        className={buttonVariants({
          variant: "default",
          className: "w-full shadow-md",
        })}
      >
        Start free trial
      </Link>
    );
  }

  if (!isLoggedIn) {
    return (
      <Link
        href="/register"
        className={buttonVariants({
          variant: popular || highlighted ? "default" : "outline",
          className: cn(
            "w-full",
            (popular || highlighted) && "shadow-md"
          ),
        })}
      >
        Sign up to upgrade
      </Link>
    );
  }

  return (
    <Button
      className="w-full"
      variant={popular || highlighted ? "default" : "outline"}
      disabled={loading}
      onClick={onCheckout}
    >
      {loading ? "Loading…" : "Upgrade"}
    </Button>
  );
}
