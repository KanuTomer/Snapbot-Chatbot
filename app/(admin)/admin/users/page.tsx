import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { AdminUserActions } from "@/components/admin/user-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function AdminUsersPage() {
  const admin = createAdminClient();

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name, platform_role, suspended_at, created_at")
    .order("created_at", { ascending: false });

  const { data: subs } = await admin
    .from("subscriptions")
    .select("user_id, status, plan:plans(name, slug)")
    .order("created_at", { ascending: false });

  const subByUser = new Map<string, { status: string; planName: string; planSlug: string }>();
  for (const sub of subs ?? []) {
    if (subByUser.has(sub.user_id)) continue;
    const plan = Array.isArray(sub.plan) ? sub.plan[0] : sub.plan;
    subByUser.set(sub.user_id, {
      status: sub.status,
      planName: plan?.name ?? "—",
      planSlug: plan?.slug ?? "",
    });
  }

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage accounts and subscriptions"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            All users ({profiles?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(profiles ?? []).map((profile) => {
                  const sub = subByUser.get(profile.id);
                  return (
                    <TableRow key={profile.id}>
                      <TableCell>
                        <div className="font-medium">{profile.full_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">
                          {profile.id.slice(0, 8)}…
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(profile.created_at).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </TableCell>
                      <TableCell>{sub?.planName ?? "—"}</TableCell>
                      <TableCell>
                        {profile.suspended_at ? (
                          <Badge variant="destructive">Suspended</Badge>
                        ) : (
                          <Badge variant="secondary">{sub?.status ?? "none"}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{profile.platform_role}</Badge>
                      </TableCell>
                      <TableCell>
                        <AdminUserActions
                          userId={profile.id}
                          isSuspended={Boolean(profile.suspended_at)}
                          currentPlanSlug={sub?.planSlug ?? "free_trial"}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {(profiles ?? []).map((profile) => {
              const sub = subByUser.get(profile.id);
              return (
                <div key={profile.id} className="space-y-2 rounded-lg border p-4">
                  <div className="font-medium">{profile.full_name || "—"}</div>
                  <p className="text-xs text-muted-foreground">
                    Joined{" "}
                    {new Date(profile.created_at).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <Badge variant="outline">{sub?.planName ?? "—"}</Badge>
                    {profile.suspended_at ? (
                      <Badge variant="destructive">Suspended</Badge>
                    ) : (
                      <Badge variant="secondary">{sub?.status ?? "none"}</Badge>
                    )}
                  </div>
                  <AdminUserActions
                    userId={profile.id}
                    isSuspended={Boolean(profile.suspended_at)}
                    currentPlanSlug={sub?.planSlug ?? "free_trial"}
                  />
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </FadeIn>
  );
}
