import { cn } from "@/lib/utils";
import type { BillingDateInfo } from "@/lib/billing/subscription-dates";
import { formatBillingDate } from "@/lib/billing/subscription-dates";

type SubscriptionDateDisplayProps = {
  info: BillingDateInfo;
  className?: string;
};

export function SubscriptionDateDisplay({
  info,
  className,
}: SubscriptionDateDisplayProps) {
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        info.variant === "danger" &&
          "border-destructive/50 bg-destructive/5 text-destructive",
        info.variant === "warning" &&
          "border-amber-500/50 bg-amber-500/5 text-amber-700 dark:text-amber-400",
        info.variant === "normal" && "border-border bg-muted/40",
        className
      )}
    >
      <span className="font-medium">{info.label}: </span>
      <span>{formatBillingDate(info.date)}</span>
    </div>
  );
}
