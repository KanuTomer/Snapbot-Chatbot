"use client";

import { useState } from "react";
import { CircleHelp, Mail } from "lucide-react";

import { ContactUsModal } from "@/components/contact/contact-us-modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ContactHelpButtonProps = {
  defaultEmail?: string;
  defaultName?: string;
  /** Full-width row for mobile navigation sheets */
  menuItem?: boolean;
  /** Footer "Contact us" button */
  footer?: boolean;
  className?: string;
};

export function ContactHelpButton({
  defaultEmail,
  defaultName,
  menuItem = false,
  footer = false,
  className,
}: ContactHelpButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {menuItem ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted cursor-pointer",
            className
          )}
        >
          <CircleHelp className="size-4 text-muted-foreground" />
          Need Help?
        </button>
      ) : footer ? (
        <p
          className={cn("mt-4 flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground cursor-pointer", className)}
          onClick={() => setOpen(true)}
        >
          <Mail className="size-4" />
          Contact us
        </p>
      ) : (
        <span className={cn("group relative inline-flex", className)}>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="cursor-pointer"
            aria-label="Contact support"
            onClick={() => setOpen(true)}
          >
            <CircleHelp className="size-4" />
          </Button>
          <span
            role="tooltip"
            className="pointer-events-none absolute top-full left-1/2 z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100"
          >
            Need help?
          </span>
        </span>
      )}

      <ContactUsModal
        open={open}
        onOpenChange={setOpen}
        defaultEmail={defaultEmail}
        defaultName={defaultName}
      />
    </>
  );
}
