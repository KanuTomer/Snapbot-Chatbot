"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

import { updateStaffNameAction } from "@/lib/actions/staff";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function StaffNameEditor({ email, name }: { email: string; name: string | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name ?? "");
  const [pending, startTransition] = useTransition();

  if (!editing) {
    return (
      <div className="flex items-center gap-1">
        <span className={name ? "font-medium" : "text-sm text-muted-foreground"}>
          {name ?? "No name"}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Edit the name for ${email}`}
          onClick={() => setEditing(true)}
        >
          <Pencil />
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await updateStaffNameAction(email, value);
          if (result.success) {
            toast.success("Name saved");
            setEditing(false);
          } else {
            toast.error(result.error ?? "Couldn't save the name");
          }
        });
      }}
    >
      <Input
        autoFocus
        aria-label={`Name for ${email}`}
        className="h-8 w-40"
        maxLength={80}
        value={value}
        disabled={pending}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button type="submit" size="sm" disabled={pending}>
        Save
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => {
          setValue(name ?? "");
          setEditing(false);
        }}
      >
        Cancel
      </Button>
    </form>
  );
}
