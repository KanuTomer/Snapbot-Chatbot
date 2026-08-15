import { redirect } from "next/navigation";
import { Code2 } from "lucide-react";

import { listApiTokensAction } from "@/lib/actions/api-tokens";
import { planAllowsApiAccess } from "@/lib/billing/plan-features";
import { getSubscription } from "@/lib/billing/usage";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { ApiAccessDocs } from "@/components/settings/api-access-docs";
import { ApiTokenForm } from "@/components/settings/api-token-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function ApiAccessSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const sub = await getSubscription(user.id);
  if (!sub || !planAllowsApiAccess(sub.plan)) {
    redirect("/dashboard");
  }

  const listResult = await listApiTokensAction();
  const tokens = listResult.success ? listResult.data.tokens : [];

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "https://your-app.com";

  return (
    <FadeIn className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="API Access"
        description="Create tokens and integrate SnapBot chat, knowledge, and imports into your apps."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Code2 className="size-4" />
            API Tokens
          </CardTitle>
          <CardDescription>
            Up to 10 active tokens. Each token includes read and chat scopes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ApiTokenForm tokens={tokens} />
        </CardContent>
      </Card>

      <ApiAccessDocs baseUrl={baseUrl} />
    </FadeIn>
  );
}
