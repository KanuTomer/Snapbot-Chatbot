"use client";

/**
 * App UI theme switcher (Light / Dark / System).
 * Separate from embeddable widget theme in lib/widget/themes.ts.
 */
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { ClientOnly } from "@/components/auth/client-only";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function ThemeToggleSkeleton() {
  return <div className="size-8 animate-pulse rounded-lg bg-muted" aria-hidden />;
}

function ThemeToggleMenu() {
  const { theme, setTheme, resolvedTheme } = useTheme();

  const Icon =
    resolvedTheme === "dark"
      ? Moon
      : resolvedTheme === "light"
        ? Sun
        : Monitor;

  const options = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ] as const;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="outline-none"
        render={
          <Button variant="outline" size="icon-sm" aria-label="Toggle theme" className="cursor-pointer" />
        }
      >
        <Icon className="size-4" />
        <span className="sr-only">Toggle theme</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        {options.map(({ value, label, icon: OptionIcon }) => (
          <DropdownMenuItem
            key={value}
            nativeButton
            render={
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 cursor-pointer",
                  theme === value && "font-medium text-primary"
                )}
                onClick={() => setTheme(value)}
              />
            }
          >
            <OptionIcon className="size-4" />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemeToggle() {
  return (
    <ClientOnly fallback={<ThemeToggleSkeleton />}>
      <ThemeToggleMenu />
    </ClientOnly>
  );
}
