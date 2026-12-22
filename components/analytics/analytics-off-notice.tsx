import Link from "next/link";

import { Alert, AlertDescription } from "@/components/ui/alert";

/** Shown on analytics pages while the org's analytics switch is off. */
export function AnalyticsOffNotice({ orgId }: { orgId: string }) {
  return (
    <Alert>
      <AlertDescription>
        Analytics is off for this organization, so nothing new is recorded here. Anything
        shown is from before it was turned off.{" "}
        <Link href={`/organizations/${orgId}/settings`} className="underline">
          Change in settings
        </Link>
      </AlertDescription>
    </Alert>
  );
}
