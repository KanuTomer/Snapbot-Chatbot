import Link from "next/link";
import { BotIcon } from "lucide-react";

import { AuthBrandPanel } from "@/components/auth/auth-brand-panel";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <AuthBrandPanel />
      <div className="flex flex-1 flex-col">
        <div className="hidden items-center justify-end p-4 lg:flex">
          <ThemeToggle />
        </div>
        <header className="glass-header lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <BotIcon className="size-5 text-primary" />
              SnapBot
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
