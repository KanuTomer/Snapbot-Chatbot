import Link from "next/link";
import { Check } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiKeyForm } from "@/components/settings/api-key-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default async function ByokOnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: keys } = await supabase
    .from("user_api_keys")
    .select("provider, key_hint, active, chat_model")
    .eq("user_id", user.id);

  const geminiKey = keys?.find((k) => k.provider === "gemini");
  const ready = Boolean(geminiKey?.active);

  const steps = [
    { label: "Account created", done: true },
    { label: "Add Gemini API key", done: ready },
    { label: "Start building", done: ready },
  ];

  return (
    <FadeIn className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Set up your Gemini key"
        description="Your BYOK plan requires your own Gemini API key before you can use the dashboard."
      />

      <div className="flex items-center gap-2">
        {steps.map((step, i) => (
          <div key={step.label} className="flex flex-1 items-center gap-2">
            <div
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                step.done
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {step.done ? <Check className="size-3" /> : i + 1}
            </div>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {step.label}
            </span>
            {i < steps.length - 1 && (
              <div className="hidden h-px flex-1 bg-border sm:block" />
            )}
          </div>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Gemini API Key</CardTitle>
          <CardDescription>
            Powers chat responses and FAQ generation
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ApiKeyForm
            provider="gemini"
            hasExisting={Boolean(geminiKey)}
            currentChatModel={geminiKey?.chat_model}
          />
        </CardContent>
      </Card>

      {ready && (
        <Button render={<Link href="/dashboard" />} className="w-full">
          Continue to dashboard
        </Button>
      )}
    </FadeIn>
  );
}
