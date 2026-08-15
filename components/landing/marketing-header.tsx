"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BotIcon, Menu } from "lucide-react";

import { ContactHelpButton } from "@/components/contact/contact-help-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type MarketingHeaderProps = {
  user: boolean;
  userEmail?: string | null;
  userName?: string | null;
};

export function MarketingHeader({
  user,
  userEmail,
  userName,
}: MarketingHeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full overflow-x-clip transition-all duration-300",
        scrolled
          ? "border-b border-border/80 bg-background/80 shadow-sm backdrop-blur-md"
          : "border-b border-transparent bg-background/0"
      )}
    >
      <div className="mx-auto flex h-16 w-full min-w-0 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo Identity */}
        <Link
          href="/"
          className="flex items-center gap-2.5 font-bold tracking-tight text-foreground transition-opacity hover:opacity-90"
        >
          <div className="flex size-8 items-center justify-center rounded-lg text-primary">
            <BotIcon className="size-8 animate-pulse" />
          </div>
          <span className="text-lg mt-1">SnapBot</span>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden items-center gap-6 md:flex">
          <Link
            href="#features"
            className="relative h-16 flex items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:scale-x-0 after:bg-purple-600 after:transition-transform after:duration-300 hover:after:scale-x-100"
          >
            Features
          </Link>
          <Link
            href="#workflow"
            className="relative h-16 flex items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:scale-x-0 after:bg-purple-600 after:transition-transform after:duration-300 hover:after:scale-x-100"
          >
            How it works
          </Link>
          <Link
            href="#demo"
            className="relative h-16 flex items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:scale-x-0 after:bg-purple-600 after:transition-transform after:duration-300 hover:after:scale-x-100"
          >
            Live Demo
         </Link>
          <Link
            href="#pricing"
            className="relative h-16 flex items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:scale-x-0 after:bg-purple-600 after:transition-transform after:duration-300 hover:after:scale-x-100"
          >
            Pricing
          </Link>
        </nav>

        {/* Action Controls & Responsive Menu Anchors */}
        <div className="flex items-center gap-2">
          {/* Desktop Only Identity & Support Elements */}
          <div className="hidden items-center gap-2 md:flex">
            <ContactHelpButton
              defaultEmail={userEmail ?? undefined}
              defaultName={userName ?? undefined}
            />
            {user ? (
              <Link href="/dashboard" className={buttonVariants({ variant: "default", size: "sm" })}>
                Dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  Sign in
                </Link>
                <Link href="/register" className={buttonVariants({ variant: "default", size: "sm" })}>
                  Get Started
                </Link>
              </>
            )}
          </div>

          {/* ThemeToggle remains visible on small viewports outside the Sheet element */}
          <ThemeToggle />

          {/* Mobile Sheet Trigger Control Wrapper */}
          <Sheet>
          <SheetTrigger className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 hover:bg-accent hover:text-accent-foreground size-9 cursor-pointer">
            <Menu className="size-5" />
            <span className="sr-only">Toggle menu</span>
          </SheetTrigger>
            <SheetContent side="right" className="flex w-full max-w-xs flex-col justify-between p-6">
              <div>
                <SheetHeader className="text-left">
                  <SheetTitle className="flex items-center gap-2 text-lg font-bold">
                    <BotIcon className="size-5 text-primary" />
                    <span>Menu</span>
                  </SheetTitle>
                </SheetHeader>

                <nav className="mt-6 flex flex-col gap-1.5">
                  <Link
                    href="#features"
                    className="flex rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    Features
                  </Link>
                  <Link
                    href="#workflow"
                    className="flex rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    How it works
                  </Link>
                  <Link
                    href="#demo"
                    className="flex rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    Live Demo
                  </Link>
                  <Link
                    href="#pricing"
                    className="flex rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    Pricing
                  </Link>
                </nav>
              </div>

              {/* Mobile CTA Options Placement */}
              <div className="space-y-3 border-t pt-4">
                <ContactHelpButton
                  menuItem
                  defaultEmail={userEmail ?? undefined}
                  defaultName={userName ?? undefined}
                />
                {user ? (
                  <Link href="/dashboard" className={buttonVariants({ className: "w-full" })}>
                    Go to dashboard
                  </Link>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Link href="/login" className={buttonVariants({ variant: "outline", className: "w-full" })}>
                      Sign in
                    </Link>
                    <Link href="/register" className={buttonVariants({ className: "w-full" })}>
                      Get started free
                    </Link>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
