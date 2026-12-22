import type { Metadata } from "next";
import { Cpu, Globe, KeyRound } from "lucide-react";

import {
  isChatModelId,
  loadGeminiConnection,
  loadModelOptions,
  loadPlatformSettings,
} from "@/lib/admin/platform-settings";
import { formatStableDate } from "@/lib/format/date";
import { createAdminClient } from "@/lib/supabase/admin";
import { DefaultModelForm } from "@/components/admin/default-model-form";
import { ProviderKeyRow } from "@/components/admin/provider-key-row";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Providers and model",
  description: "Provider keys, the default chat model and model prices",
};

const CONNECTION_LABEL = {
  vertex: "Vertex AI service account",
  api_key: "Gemini API key",
} as const;

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

type KeyConfig = { encrypted_key: string | null; active: boolean } | undefined;

function keyStatus(config: KeyConfig): string {
  if (!config?.encrypted_key) return "No key";
  return config.active ? "Active" : "Off";
}

export default async function AdminAiPage() {
  const admin = createAdminClient();
  const [platform, modelOptions, connection, { data: configs }, { data: prices }] =
    await Promise.all([
      loadPlatformSettings(),
      loadModelOptions(),
      loadGeminiConnection(),
      admin.from("provider_configs").select("provider, encrypted_key, active, updated_at"),
      admin
        .from("ai_model_prices")
        .select("model, input_usd_per_million, output_usd_per_million, source")
        .order("model"),
    ]);

  const openai = configs?.find((config) => config.provider === "openai");
  const gemini = configs?.find((config) => config.provider === "gemini");
  const firecrawl = configs?.find((config) => config.provider === "firecrawl");
  const models = modelOptions.models.map((model) => ({ ...model, chat: isChatModelId(model.id) }));
  const defaultPrice = prices?.find((price) => price.model === platform.defaultModel);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Providers and model"
        description="Which AI services every project runs on, and what they cost"
        breadcrumbs={[{ label: "Admin" }, { label: "AI and keys" }]}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Chat model"
          value={platform.defaultModel}
          description={
            defaultPrice
              ? `${usd.format(Number(defaultPrice.input_usd_per_million))} in · ${usd.format(Number(defaultPrice.output_usd_per_million))} out per 1M tokens`
              : "No price set, so its spend shows as unpriced"
          }
          icon={Cpu}
        />
        <StatCard
          label="AI provider"
          value={openai?.active ? "OpenAI" : gemini?.active ? "Gemini" : "No key"}
          description={
            openai?.active
              ? "OpenAI API key"
              : connection
                ? CONNECTION_LABEL[connection]
                : "Chat, search and FAQs need one"
          }
          icon={KeyRound}
        />
        <StatCard
          label="Firecrawl"
          value={keyStatus(firecrawl)}
          description="Website imports"
          icon={Globe}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Provider keys</CardTitle>
            <CardDescription>
              Shared by every project. Use OpenAI or Gemini, one at a time. There&apos;s no
              fallback: if a key is off, that feature stops for everyone. After switching between
              them, re-index every project that has knowledge.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <ProviderKeyRow
              provider="openai"
              name="OpenAI"
              purpose="Chat answers, question search, knowledge indexing and FAQ generation."
              configured={Boolean(openai?.encrypted_key)}
              active={openai?.active ?? false}
              updatedAtLabel={openai?.updated_at ? formatStableDate(openai.updated_at) : null}
              replaces={gemini?.active ? "Gemini" : null}
            />
            <ProviderKeyRow
              provider="gemini"
              name="Gemini"
              purpose="Chat answers, question search, knowledge indexing and FAQ generation."
              configured={Boolean(gemini?.encrypted_key)}
              active={gemini?.active ?? false}
              connection={connection ? CONNECTION_LABEL[connection] : null}
              updatedAtLabel={gemini?.updated_at ? formatStableDate(gemini.updated_at) : null}
              replaces={openai?.active ? "OpenAI" : null}
            />
            <ProviderKeyRow
              provider="firecrawl"
              name="Firecrawl"
              purpose="Crawling websites when importing knowledge."
              configured={Boolean(firecrawl?.encrypted_key)}
              active={firecrawl?.active ?? false}
              updatedAtLabel={firecrawl?.updated_at ? formatStableDate(firecrawl.updated_at) : null}
            />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Default chat model</CardTitle>
              <CardDescription>
                Used for chat answers and FAQ generation in every project that hasn&apos;t
                chosen its own. The list comes straight from your AI provider, so new models
                appear on their own.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DefaultModelForm
                defaultModel={platform.defaultModel}
                models={models}
                prices={(prices ?? []).map((price) => ({
                  model: price.model,
                  input: Number(price.input_usd_per_million),
                  output: Number(price.output_usd_per_million),
                }))}
                modelsError={modelOptions.modelsError}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Model prices</CardTitle>
              <CardDescription>
                USD per 1M tokens, used to cost AI spend. Thinking tokens count at the output rate.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Model</TableHead>
                    <TableHead className="text-right">Input</TableHead>
                    <TableHead className="pr-4 text-right">Output</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(prices ?? []).map((price) => (
                    <TableRow key={price.model}>
                      <TableCell className="pl-4">
                        <div className="font-medium">{price.model}</div>
                        {price.source && (
                          <div className="text-xs text-muted-foreground">{price.source}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {usd.format(Number(price.input_usd_per_million))}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        {Number(price.output_usd_per_million) > 0
                          ? usd.format(Number(price.output_usd_per_million))
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </FadeIn>
  );
}
