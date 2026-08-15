import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type SectionProps = {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  withSeparator?: boolean;
};

export function Section({
  title,
  description,
  action,
  children,
  className,
  withSeparator = false,
}: SectionProps) {
  return (
    <section className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      {withSeparator && <Separator />}
      {children}
    </section>
  );
}
