import Link from "next/link";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { Alert, AlertDescription } from "@/components/ui/alert";

type BillingAlert =
  | { type: "past_due"; graceEndsAt: string | null }
  | { type: "expired" };

type DashboardShellProps = {
  children: React.ReactNode;
  userEmail: string;
  userName?: string | null;
  showApiKeys?: boolean;
  showApiAccess?: boolean;
  billingAlert?: BillingAlert | null;
  supportEmail?: string;
};

export function DashboardShell({
  children,
  userEmail,
  userName,
  showApiKeys = false,
  showApiAccess = false,
  billingAlert,
  supportEmail,
}: DashboardShellProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <DashboardHeader
        userEmail={userEmail}
        userName={userName}
        showApiKeys={showApiKeys}
        showApiAccess={showApiAccess}
      />
      {billingAlert?.type === "past_due" && (
        <Alert variant="destructive" className="rounded-none border-x-0">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Payment failed. Renew before{" "}
              {billingAlert.graceEndsAt
                ? new Date(billingAlert.graceEndsAt).toLocaleDateString("en-IN")
                : "grace period ends"}{" "}
              to keep access.
              {supportEmail && (
                <>
                  {" "}
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-medium underline underline-offset-4"
                  >
                    Contact support
                  </a>
                </>
              )}
            </span>
            <Link href="/billing" className="font-medium underline underline-offset-4">
              Go to billing
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {billingAlert?.type === "expired" && (
        <Alert variant="destructive" className="rounded-none border-x-0">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>Your subscription has expired.</span>
            <Link href="/billing" className="font-medium underline underline-offset-4">
              Upgrade now
            </Link>
          </AlertDescription>
        </Alert>
      )}
      <main className="flex-1 py-6">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
