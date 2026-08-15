import { createClient } from "@/lib/supabase/server";
import { getSubscription } from "@/lib/billing/usage";
import { LandingCta } from "@/components/landing/landing-cta";
import { LandingDemo } from "@/components/landing/landing-demo";
import { LandingFeatures } from "@/components/landing/landing-features";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingSocialProof } from "@/components/landing/landing-social-proof";
import { LandingUseCases } from "@/components/landing/landing-use-cases";
import { LandingWorkflow } from "@/components/landing/landing-workflow";
import { MarketingFooter } from "@/components/landing/marketing-footer";
import { MarketingHeader } from "@/components/landing/marketing-header";
import { PricingSection } from "@/components/landing/pricing-section";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: plans } = await supabase
    .from("plans")
    .select("*")
    .eq("active", true)
    .order("price_inr", { ascending: true });

  const subscription = user ? await getSubscription(user.id) : null;
  const currentPlanSlug = subscription?.plan.slug ?? null;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const { data: profile } = user
    ? await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col overflow-x-clip bg-background text-foreground antialiased">
      <MarketingHeader
        user={Boolean(user)}
        userEmail={user?.email}
        userName={profile?.full_name}
      />

      <main className="min-w-0 flex-1 overflow-x-clip">
        <LandingHero isLoggedIn={Boolean(user)} />
        <LandingSocialProof />
        <LandingWorkflow />
        <LandingFeatures />
        <LandingDemo appUrl={appUrl} />
        <LandingUseCases />
        <PricingSection
          plans={plans ?? []}
          isLoggedIn={Boolean(user)}
          currentPlanSlug={currentPlanSlug}
        />
        <LandingCta isLoggedIn={Boolean(user)} />
      </main>

      <MarketingFooter
        userEmail={user?.email}
        userName={profile?.full_name}
      />
    </div>
  );
}
