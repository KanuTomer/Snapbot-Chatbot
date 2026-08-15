import { cn } from "@/lib/utils";

type PageContainerProps = {
  children: React.ReactNode;
  className?: string;
  variant?: "dashboard" | "marketing" | "narrow";
};

const maxWidth = {
  dashboard: "max-w-6xl",
  marketing: "max-w-7xl",
  narrow: "max-w-4xl",
} as const;

export function PageContainer({
  children,
  className,
  variant = "dashboard",
}: PageContainerProps) {
  return (
    <div className={cn("mx-auto w-full px-4 sm:px-6", maxWidth[variant], className)}>
      {children}
    </div>
  );
}
