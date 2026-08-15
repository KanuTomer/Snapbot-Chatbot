import { createAdminClient } from "@/lib/supabase/admin";
import { listGeminiGenerativeModels } from "@/lib/gemini/list-models";
import { getPlatformGeminiKey } from "@/lib/providers/platform-key";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SystemSettingsForm } from "@/components/admin/system-settings-form";

export default async function AdminSettingsPage() {
  const admin = createAdminClient();
  const { data: settings } = await admin.from("system_settings").select("*");

  const map = Object.fromEntries(
    (settings ?? []).map((s) => [s.key, s.value])
  );

  const defaultModel = String(
    map.default_ai_model ?? "gemini-3.5-flash-lite"
  ).replace(
    /"/g,
    ""
  );

  let models: Awaited<ReturnType<typeof listGeminiGenerativeModels>> = [];
  let modelsError: string | undefined;

  const platformKey = await getPlatformGeminiKey();
  if (!platformKey) {
    modelsError =
      "No active Gemini platform key configured. Add one in Provider Keys.";
  } else {
    try {
      models = await listGeminiGenerativeModels(platformKey);
    } catch (error) {
      modelsError =
        error instanceof Error ? error.message : "Failed to load Gemini models";
    }
  }

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="System Settings"
        description="Platform-wide configuration"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <SystemSettingsForm
            maintenanceMode={
              map.maintenance_mode === true || map.maintenance_mode === "true"
            }
            trialDays={Number(map.trial_duration_days ?? 3)}
            defaultModel={defaultModel}
            supportEmail={String(
              map.support_email ?? "anshdubey3443@gmail.com"
            ).replace(/"/g, "")}
            models={models}
            modelsError={modelsError}
          />
        </CardContent>
      </Card>
    </FadeIn>
  );
}
