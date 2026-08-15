import { createAdminClient } from "@/lib/supabase/admin";
import { formatStableDate } from "@/lib/format/date";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProviderKeyForm } from "@/components/admin/provider-key-form";

export default async function AdminProviderKeysPage() {
  const admin = createAdminClient();
  const { data: configs } = await admin.from("provider_configs").select("*");

  const gemini = configs?.find((c) => c.provider === "gemini");
  const firecrawl = configs?.find((c) => c.provider === "firecrawl");

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Provider Keys"
        description="Manage platform Gemini and Firecrawl API keys (encrypted at rest)"
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Gemini</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">
              Used by free trial and managed plan users for chat, embeddings, and
              FAQ generation. Configure here — no environment variable fallback.
            </p>
            <ProviderKeyForm
              provider="gemini"
              configured={Boolean(gemini?.encrypted_key)}
              active={gemini?.active ?? false}
              updatedAtLabel={
                gemini?.updated_at
                  ? formatStableDate(gemini.updated_at)
                  : null
              }
            />
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Firecrawl</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">
              Platform key for website crawling across all users. Configure here
              — no environment variable fallback.
            </p>
            <ProviderKeyForm
              provider="firecrawl"
              configured={Boolean(firecrawl?.encrypted_key)}
              active={firecrawl?.active ?? false}
              updatedAtLabel={
                firecrawl?.updated_at
                  ? formatStableDate(firecrawl.updated_at)
                  : null
              }
            />
          </CardContent>
        </Card>
      </div>
    </FadeIn>
  );
}
