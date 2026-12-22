import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { loadShellData } from "@/lib/layout/shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const shell = await loadShellData();
  if (shell === "signed_out") redirect("/login");
  if (shell === "no_access") redirect("/no-access");
  if (!shell.isAdmin) redirect("/organizations");

  return <AppShell {...shell}>{children}</AppShell>;
}
