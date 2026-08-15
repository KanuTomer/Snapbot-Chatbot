"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";

function AuthFormSkeleton() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div className="h-7 w-40 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-4 w-56 animate-pulse rounded bg-muted" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-10 animate-pulse rounded-lg bg-muted" />
        <div className="h-10 animate-pulse rounded-lg bg-muted" />
      </CardContent>
      <CardFooter>
        <div className="h-9 w-full animate-pulse rounded-lg bg-muted" />
      </CardFooter>
    </Card>
  );
}

type ClientOnlyProps = {
  children: ReactNode;
  fallback?: ReactNode;
};

const subscribeToHydration = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/** Avoid hydration mismatches from browser extensions muting form inputs before React loads. */
export function ClientOnly({ children, fallback }: ClientOnlyProps) {
  const mounted = useSyncExternalStore(
    subscribeToHydration,
    getClientSnapshot,
    getServerSnapshot
  );

  if (!mounted) {
    return fallback ?? <AuthFormSkeleton />;
  }

  return children;
}
