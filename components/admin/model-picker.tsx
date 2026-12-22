"use client";

import { useMemo, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronsUpDown } from "lucide-react";

import { groupModelOptions, type ModelOption } from "@/lib/admin/model-options";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type ModelPrice = { model: string; input: number; output: number };

type ModelPickerProps = {
  value: string;
  onChange: (model: string) => void;
  models: ModelOption[];
  prices: ModelPrice[];
  disabled?: boolean;
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 3,
});

function priceLabel(price: ModelPrice) {
  return `${usd.format(price.input)} in · ${usd.format(price.output)} out`;
}

/** Searchable model list: priced chat models first, the rest under "Other". */
export function ModelPicker({ value, onChange, models, prices, disabled }: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const priceFor = useMemo(() => new Map(prices.map((price) => [price.model, price])), [prices]);
  const hiddenCount = models.filter((model) => !model.chat).length;

  const groups = useMemo(
    () => groupModelOptions(models, new Set(priceFor.keys()), { value, query, showAll }),
    [models, priceFor, query, showAll, value]
  );

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger
        disabled={disabled}
        aria-label="Default chat model"
        render={
          <Button
            type="button"
            variant="outline"
            className="h-9 w-full min-w-0 flex-1 justify-between font-normal"
          />
        }
      >
        <span className="truncate">{value || "Choose a model"}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={4} className="z-50">
          <Popover.Popup className="w-(--anchor-width) min-w-72 rounded-lg border bg-popover text-popover-foreground shadow-md outline-none">
            <div className="border-b p-2">
              <Input
                autoFocus
                aria-label="Search models"
                placeholder="Search models"
                className="h-8"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="max-h-72 overflow-y-auto p-1">
              {groups.length === 0 && (
                <p className="px-2 py-3 text-sm text-muted-foreground">No models match.</p>
              )}
              {groups.map((group) => (
                <div key={group.label}>
                  <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                    {group.label}
                  </p>
                  {group.items.map((model) => {
                    const price = priceFor.get(model.id);
                    return (
                      <button
                        key={model.id}
                        type="button"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => {
                          onChange(model.id);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        <Check
                          className={cn("size-4 shrink-0", model.id !== value && "invisible")}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate">{model.id}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {model.shutdownDate
                            ? `Retires ${model.shutdownDate}`
                            : price
                              ? priceLabel(price)
                              : "No price"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {hiddenCount > 0 && (
              <label className="flex items-center gap-2 border-t p-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  className="size-3.5 accent-primary"
                  checked={showAll}
                  onChange={(event) => setShowAll(event.target.checked)}
                />
                Show {hiddenCount} models that can&apos;t chat
              </label>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
