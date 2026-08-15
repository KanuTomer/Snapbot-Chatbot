import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type FeatureTileProps = {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
  metric?: string;
  ctaLabel: string;
  className?: string;
};

export function FeatureTile({
  href,
  icon: Icon,
  title,
  description,
  metric,
  ctaLabel,
  className,
}: FeatureTileProps) {
  return (
    <Card size="sm" data-interactive="true" className={cn("group transition-colors hover:border-primary/30", className)}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex size-8 items-center justify-center rounded-md bg-primary/10">
            <Icon className="size-4 text-primary" />
          </div>
          {metric && (
            <span className="text-xs font-medium text-muted-foreground">{metric}</span>
          )}
        </div>
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription className="line-clamp-2">{description}</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-between"
          render={<Link href={href} />}
        >
          {ctaLabel}
          <ArrowRight className="size-3.5 opacity-50 transition-transform group-hover:translate-x-0.5" />
        </Button>
      </CardContent>
    </Card>
  );
}
