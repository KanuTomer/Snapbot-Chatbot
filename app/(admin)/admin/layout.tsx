import Link from "next/link";
import { redirect } from "next/navigation";
import { BotIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AdminMobileNav, AdminSidebar } from "@/components/admin/admin-nav";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("platform_role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.platform_role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="glass-header sticky top-0 z-50 supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <AdminMobileNav />
            <div className="flex items-center gap-2 font-semibold">
              <BotIcon className="size-5 text-primary animate-pulse" />
              <span>
                SnapBot
              </span>
              <span className="font-normal text-muted-foreground">Admin Panel</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/dashboard"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Back to app
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6 sm:px-6">
        <aside className="hidden w-44 shrink-0 md:block">
          <AdminSidebar />
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
