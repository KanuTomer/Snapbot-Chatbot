import Link from "next/link";

import { createAdminClient } from "@/lib/supabase/admin";
import { getCreditBreakdownForUser } from "@/lib/billing/usage-breakdown";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CreditBreakdownTable } from "@/components/billing/credit-ledger";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function AdminUsagePage() {
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from("usage_tracking")
    .select("*")
    .order("period", { ascending: false })
    .limit(50);

  const { data: profiles } = await admin.from("profiles").select("id, full_name");
  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name])
  );

  const recentUserIds = [...new Set((rows ?? []).slice(0, 5).map((r) => r.user_id))];
  const breakdowns = await Promise.all(
    recentUserIds.map(async (userId) => ({
      userId,
      items: await getCreditBreakdownForUser(userId),
    }))
  );
  const breakdownMap = new Map(breakdowns.map((b) => [b.userId, b.items]));

  return (
    <FadeIn className="space-y-6">
      <PageHeader title="Usage" description="Monthly usage by user" />
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Usage records</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Messages</TableHead>
                  <TableHead>Crawls</TableHead>
                  <TableHead>Resyncs</TableHead>
                  <TableHead>Pages</TableHead>
                  <TableHead>FAQ</TableHead>
                  <TableHead>Credits</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(rows ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link href="/admin/users" className="hover:underline">
                        {profileMap.get(row.user_id) ?? row.user_id.slice(0, 8)}
                      </Link>
                    </TableCell>
                    <TableCell>{row.period}</TableCell>
                    <TableCell>{row.messages_used}</TableCell>
                    <TableCell>{row.crawls_used}</TableCell>
                    <TableCell>{row.resyncs_used}</TableCell>
                    <TableCell>{row.pages_indexed}</TableCell>
                    <TableCell>{row.faq_generations_used}</TableCell>
                    <TableCell>{Number(row.credits_used).toFixed(1)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {recentUserIds.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Credit breakdown (recent users)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {recentUserIds.map((userId) => (
              <div key={userId}>
                <h3 className="mb-2 text-sm font-medium">
                  {profileMap.get(userId) ?? userId.slice(0, 8)}
                </h3>
                <CreditBreakdownTable items={breakdownMap.get(userId) ?? []} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </FadeIn>
  );
}
