"use client";

import Link from "next/link";
import {
  BookOpen,
  Building2,
  Code2,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  BotIcon,
  User,
} from "lucide-react";

import { ContactHelpButton } from "@/components/contact/contact-help-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ClientOnly } from "@/components/auth/client-only";
import { logoutAction } from "@/lib/actions/auth";
import { NavLink } from "@/components/layout/nav-link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/organizations", label: "Organizations", icon: Building2 },
  { href: "/knowledge", label: "Knowledge", icon: BookOpen },
  { href: "/billing", label: "Billing", icon: CreditCard },
];

type DashboardHeaderProps = {
  userEmail: string;
  userName?: string | null;
  showApiKeys: boolean;
  showApiAccess: boolean;
};

function UserMenuSkeleton() {
  return (
    <div className="size-8 animate-pulse rounded-full bg-muted" aria-hidden />
  );
}

export function DashboardHeader({
  userEmail,
  userName,
  showApiKeys,
  showApiAccess,
}: DashboardHeaderProps) {
  const initials = (userName ?? userEmail)
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const extraNavItems = [
    ...(showApiAccess
      ? [{ href: "/settings/api-access", label: "API Access", icon: Code2 }]
      : []),
    ...(showApiKeys
      ? [{ href: "/settings/api-keys", label: "API Keys", icon: KeyRound }]
      : []),
  ];

  const mobileItems = [...navItems, ...extraNavItems];

  return (
    <header className="glass-header sticky top-0 z-50 supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
            <BotIcon className="size-5 text-primary" />
            <span>SnapBot</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink key={item.href} {...item} />
            ))}
            {showApiAccess && (
              <NavLink href="/settings/api-access" icon={Code2} label="API Access" />
            )}
            {showApiKeys && (
              <NavLink href="/settings/api-keys" icon={KeyRound} label="API Keys" />
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ContactHelpButton
            defaultEmail={userEmail}
            defaultName={userName ?? undefined}
          />
          <ThemeToggle />
          <ClientOnly fallback={<UserMenuSkeleton />}>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="outline-none"
              render={
                <Button
                  variant="ghost"
                  className="relative size-8 rounded-full p-0"
                />
              }
            >
              <Avatar>
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <div className="flex flex-col space-y-1">
                    {userName && (
                      <p className="text-sm font-medium leading-none">{userName}</p>
                    )}
                    <p className="text-xs text-muted-foreground">{userEmail}</p>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                nativeButton={false}
                render={
                  <Link href="/settings/profile" className="flex w-full items-center gap-2" />
                }
              >
                <User className="size-4" />
                Profile settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {mobileItems.map((item) => (
                <MenuLink key={item.href} {...item} />
              ))}
              <DropdownMenuSeparator />
              <form action={logoutAction} className="contents">
                <DropdownMenuItem
                  variant="destructive"
                  nativeButton
                  render={
                    <button
                      type="submit"
                      className="flex w-full items-center gap-2"
                    />
                  }
                >
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </form>
            </DropdownMenuContent>
          </DropdownMenu>
        </ClientOnly>
        </div>
      </div>
    </header>
  );
}

function MenuLink({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <DropdownMenuItem
      nativeButton={false}
      render={
        <Link href={href} className="flex w-full items-center gap-2" />
      }
    >
      <Icon className="size-4" />
      {label}
    </DropdownMenuItem>
  );
}
