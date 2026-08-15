import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getSubscription } from "@/lib/billing/usage";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiKeyForm } from "@/components/settings/api-key-form";

export default async function ApiKeysSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const sub = await getSubscription(user.id);
  const allowCustom = sub?.plan.allow_custom_api ?? false;

  if (!allowCustom) {
    redirect("/dashboard");
  }

  const { data: keys } = await supabase
    .from("user_api_keys")
    .select("provider, key_hint, active, chat_model")
    .eq("user_id", user.id);

  const geminiKey = keys?.find((k) => k.provider === "gemini");

  return (
    <FadeIn className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="API Keys"
        description="Manage your Gemini API key for your BYOK plan. Website crawling uses the platform Firecrawl key."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <KeyRound className="size-4" />
            Gemini API Key
          </CardTitle>
          <CardDescription>
            {geminiKey?.key_hint
              ? `Current key: ${geminiKey.key_hint}`
              : "No key configured"}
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
    </FadeIn>
  );
}
