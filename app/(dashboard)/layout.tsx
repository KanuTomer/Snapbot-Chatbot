import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { loadShellData } from "@/lib/layout/shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const shell = await loadShellData();
  if (shell === "signed_out") redirect("/login");
  // The proxy signs non-staff users out; this is the backstop.
  if (shell === "no_access") redirect("/no-access");

  return <AppShell {...shell}>{children}</AppShell>;
}
