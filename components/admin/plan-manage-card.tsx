"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

import {
  updatePlanAction,
  type PlanUpdateInput,
} from "@/lib/actions/admin/billing";
import { AdminPlanToggle } from "@/components/admin/plan-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Plan } from "@/types";

function formatInr(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

type PlanManageCardProps = {
  plan: Plan;
};

function createDraft(plan: Plan): PlanUpdateInput {
  return {
    name: plan.name,
    price_inr: plan.price_inr,
    credits_monthly: plan.credits_monthly,
    max_chatbots: plan.max_chatbots,
    max_websites: plan.max_websites,
    max_pages: plan.max_pages,
    max_messages: plan.max_messages,
    max_resyncs: plan.max_resyncs,
    max_faq_generations: plan.max_faq_generations,
    trial_days: plan.trial_days,
    max_team_members: plan.max_team_members,
    allow_custom_api: plan.allow_custom_api,
    allow_managed_api: plan.allow_managed_api,
    allow_white_label: plan.allow_white_label,
    allow_api_access: plan.allow_api_access,
  };
}

function boolField(
  id: string,
  label: string,
  checked: boolean,
  onChange: (v: boolean) => void
) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded border"
      />
      {label}
    </label>
  );
}

export function PlanManageCard({ plan }: PlanManageCardProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<PlanUpdateInput>(() => createDraft(plan));

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraft(createDraft(plan));
    }
    setOpen(nextOpen);
  }

  function updateField<K extends keyof PlanUpdateInput>(
    key: K,
    value: PlanUpdateInput[K]
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function handleSave() {
    startTransition(async () => {
      const result = await updatePlanAction(plan.id, draft);
      if (result.success) {
        toast.success("Plan updated");
        setOpen(false);
      } else {
        toast.error(result.error ?? "Failed to update plan");
      }
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>{plan.name}</CardTitle>
          <p className="text-sm text-muted-foreground">{plan.slug}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Sheet open={open} onOpenChange={handleOpenChange}>
            <SheetTrigger
              render={
                <Button variant="outline" size="sm">
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
              }
            />
            <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
              <SheetHeader>
                <SheetTitle>Edit plan — {plan.slug}</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-4">
                <div className="space-y-1">
                  <Label htmlFor={`name-${plan.id}`}>Name</Label>
                  <Input
                    id={`name-${plan.id}`}
                    value={draft.name ?? ""}
                    onChange={(e) => updateField("name", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`price-${plan.id}`}>Price (paise)</Label>
                  <Input
                    id={`price-${plan.id}`}
                    type="number"
                    value={draft.price_inr ?? 0}
                    onChange={(e) =>
                      updateField("price_inr", Number(e.target.value))
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      ["credits_monthly", "Credits/mo"],
                      ["max_chatbots", "Max chatbots"],
                      ["max_websites", "Max Crawls"],
                      ["max_pages", "Max pages"],
                      ["max_messages", "Max messages"],
                      ["max_resyncs", "Max resyncs"],
                      ["max_faq_generations", "Max FAQ gens"],
                      ["trial_days", "Trial days"],
                      ["max_team_members", "Team members"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={`${key}-${plan.id}`}>{label}</Label>
                      <Input
                        id={`${key}-${plan.id}`}
                        type="number"
                        value={draft[key] ?? 0}
                        onChange={(e) =>
                          updateField(key, Number(e.target.value))
                        }
                      />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {boolField(
                    `byok-${plan.id}`,
                    "BYOK",
                    Boolean(draft.allow_custom_api),
                    (v) => updateField("allow_custom_api", v)
                  )}
                  {boolField(
                    `managed-${plan.id}`,
                    "Managed API",
                    Boolean(draft.allow_managed_api),
                    (v) => updateField("allow_managed_api", v)
                  )}
                  {boolField(
                    `wl-${plan.id}`,
                    "White label",
                    Boolean(draft.allow_white_label),
                    (v) => updateField("allow_white_label", v)
                  )}
                  {boolField(
                    `api-${plan.id}`,
                    "API access",
                    Boolean(draft.allow_api_access),
                    (v) => updateField("allow_api_access", v)
                  )}
                </div>
                <Button className="w-full" onClick={handleSave} disabled={pending}>
                  {pending ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
          <AdminPlanToggle planId={plan.id} active={plan.active} />
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="text-lg font-semibold">{formatInr(plan.price_inr)}/mo</p>
        <div className="flex flex-wrap gap-1">
          {plan.allow_custom_api && <Badge variant="outline">BYOK</Badge>}
          {plan.allow_managed_api && <Badge variant="outline">Managed</Badge>}
          {plan.allow_white_label && <Badge variant="outline">White label</Badge>}
        </div>
        <ul className="text-muted-foreground">
          <li>
            {plan.max_chatbots} chatbots · {plan.max_websites} websites
          </li>
          <li>
            {plan.max_messages.toLocaleString()} messages · {plan.credits_monthly}{" "}
            credits/mo
          </li>
          <li>
            {plan.max_pages.toLocaleString()} pages · {plan.max_faq_generations} FAQ
            gens
          </li>
          {plan.razorpay_plan_id && (
            <li className="font-mono text-xs">
              Razorpay: {plan.razorpay_plan_id}
            </li>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}
