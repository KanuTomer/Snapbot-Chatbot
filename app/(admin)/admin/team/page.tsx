import type { Metadata } from "next";

import { getAuthenticatedUser } from "@/lib/api/auth";
import { listStaffAction } from "@/lib/actions/staff";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { StaffAccessButton } from "@/components/admin/team/staff-access-button";
import { StaffNameEditor } from "@/components/admin/team/staff-name-editor";
import { StaffInviteForm } from "@/components/admin/team/staff-invite-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Team",
  description: "Who can use SnapBot",
};

const istDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export default async function AdminTeamPage() {
  const [user, result] = await Promise.all([getAuthenticatedUser(), listStaffAction()]);
  const selfEmail = user?.email?.toLowerCase();

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Team"
        description="Only people on this list can use SnapBot. Accounts are by invitation."
      />

      {!result.success ? (
        <Alert variant="destructive">
          <AlertDescription>
            {result.error === "Forbidden"
              ? "Only team admins can manage the team list."
              : result.error}
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Invite someone</CardTitle>
              <CardDescription>
                They get an email link that expires, and set their own password. Someone who
                already has an account gets access straight away.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StaffInviteForm />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Team ({result.data.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Added</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Access</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.data.map((member) => (
                      <TableRow key={member.email}>
                        <TableCell>
                          <StaffNameEditor email={member.email} name={member.name} />
                          <div className="text-xs text-muted-foreground">{member.email}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{member.role}</Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {istDate.format(new Date(member.createdAt))}
                          {member.invitedBy && (
                            <div className="text-xs">by {member.invitedBy}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          {member.disabledAt ? (
                            <div>
                              <Badge variant="destructive">Disabled</Badge>
                              <div className="mt-1 text-xs text-muted-foreground">
                                {istDate.format(new Date(member.disabledAt))}
                                {member.disabledBy && ` by ${member.disabledBy}`}
                              </div>
                            </div>
                          ) : (
                            <Badge variant="secondary">Active</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <StaffAccessButton
                            email={member.email}
                            disabled={Boolean(member.disabledAt)}
                            isSelf={member.email === selfEmail}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </FadeIn>
  );
}
