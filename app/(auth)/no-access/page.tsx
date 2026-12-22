import type { Metadata } from "next";
import Link from "next/link";
import { ShieldOff } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "No access",
  description: "This account does not have access to SnapBot",
};

export default function NoAccessPage() {
  return (
    <Card>
      <CardHeader>
        <ShieldOff className="size-6 text-muted-foreground" />
        <CardTitle>No access</CardTitle>
        <CardDescription>
          This account is not on this SnapBot workspace&apos;s team list, or has been disabled. You have been signed out.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>If you should have access, ask a SnapBot admin to invite you.</p>
        <Link href="/login" className={buttonVariants({ variant: "outline", className: "w-full" })}>
          Sign in with another account
        </Link>
      </CardContent>
    </Card>
  );
}
