"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
} from "@/lib/qualification/lead-status";
import type { LeadStatus } from "@/types";

type LeadStatusSelectProps = {
  orgId: string;
  visitorId: string;
  value: LeadStatus;
};

export function LeadStatusSelect({
  orgId,
  visitorId,
  value,
}: LeadStatusSelectProps) {
  const router = useRouter();
  const [current, setCurrent] = useState<LeadStatus>(value);
  const [pending, setPending] = useState(false);

  async function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value as LeadStatus;
    if (next === current) return;

    setPending(true);
    try {
      const response = await fetch(
        `/api/organizations/${orgId}/visitors/${visitorId}/lead-status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leadStatus: next }),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        alert(data.error ?? "Failed to update lead status");
        return;
      }

      setCurrent(next);
      router.refresh();
    } catch {
      alert("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <select
      value={current}
      onChange={handleChange}
      disabled={pending}
      className="h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30"
    >
      {LEAD_STATUSES.map((status) => (
        <option key={status} value={status}>
          {LEAD_STATUS_LABELS[status]}
        </option>
      ))}
    </select>
  );
}
