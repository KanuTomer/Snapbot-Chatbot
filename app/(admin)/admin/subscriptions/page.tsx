import { createAdminClient } from "@/lib/supabase/admin";
import { AdminSubscriptionActions } from "@/components/admin/admin-subscription-actions";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function AdminSubscriptionsPage() {
  const admin = createAdminClient();
  const { data: subs } = await admin
    .from("subscriptions")
    .select("*, plan:plans(name, slug)")
    .order("created_at", { ascending: false })
    .limit(100);

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name");

  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name])
  );

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Subscriptions"
        description="Active and historical subscriptions"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recent subscriptions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Credits</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Auto-renew</TableHead>
                  <TableHead>Razorpay sub</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(subs ?? []).map((sub) => {
                  const plan = Array.isArray(sub.plan) ? sub.plan[0] : sub.plan;
                  return (
                    <TableRow key={sub.id}>
                      <TableCell>
                        {profileMap.get(sub.user_id) ?? sub.user_id.slice(0, 8)}
                      </TableCell>
                      <TableCell>{plan?.name ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{sub.status}</Badge>
                      </TableCell>
                      <TableCell>{Number(sub.credits_remaining).toFixed(0)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {sub.expires_at
                          ? new Date(sub.expires_at).toLocaleDateString()
                          : sub.trial_ends_at
                            ? `Trial ${new Date(sub.trial_ends_at).toLocaleDateString()}`
                            : "—"}
                      </TableCell>
                      <TableCell>{sub.auto_renew ? "Yes" : "No"}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {sub.razorpay_subscription_id?.slice(0, 12) ?? "—"}
                      </TableCell>
                      <TableCell>
                        <AdminSubscriptionActions
                          subscriptionId={sub.id}
                          status={sub.status}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </FadeIn>
  );
}
