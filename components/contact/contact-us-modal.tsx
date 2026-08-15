"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { contactFormSchema } from "@/lib/validations/contact";

type ContactUsModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultEmail?: string;
  defaultName?: string;
};

export function ContactUsModal({
  open,
  onOpenChange,
  defaultEmail = "",
  defaultName = "",
}: ContactUsModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ContactUsModalContent
          onOpenChange={onOpenChange}
          defaultEmail={defaultEmail}
          defaultName={defaultName}
        />
      ) : null}
    </Dialog>
  );
}

function ContactUsModalContent({
  onOpenChange,
  defaultEmail = "",
  defaultName = "",
}: Omit<ContactUsModalProps, "open">) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!sent) return;
    const timer = window.setTimeout(() => {
      onOpenChange(false);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [sent, onOpenChange]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFieldError(null);
    setSubmitError(null);

    const parsed = contactFormSchema.safeParse({
      name,
      email,
      phone,
      subject,
      message,
      website,
    });

    if (!parsed.success) {
      setFieldError(parsed.error.issues[0].message);
      return;
    }

    setSending(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        const errorMessage =
          data.message ?? data.error ?? "Failed to send message";
        setSubmitError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      setSent(true);
    } catch {
      const errorMessage = "Something went wrong. Please try again.";
      setSubmitError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setSending(false);
    }
  }

  return (
    <DialogContent
      showCloseButton={!sending}
      className="bg-card/95 ring-1 ring-primary/10 backdrop-blur"
    >
        {sent ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <CheckCircle2 className="size-6" />
            </div>
            <DialogTitle>Message sent</DialogTitle>
            <DialogDescription>
              Thanks for reaching out. We&apos;ll get back to you soon.
            </DialogDescription>
          </div>
        ) : (
          <>
            <DialogHeader>
              <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Mail className="size-5" />
              </div>
              <DialogTitle>Contact us</DialogTitle>
              <DialogDescription>
                Have a question or need help? Send us a message and we&apos;ll
                respond as soon as we can.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden>
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-name">Name</Label>
                <Input
                  id="contact-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                  disabled={sending}
                  aria-invalid={Boolean(fieldError && !name.trim())}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-email">Email</Label>
                <Input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  disabled={sending}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-phone">
                  Phone{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Input
                  id="contact-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+91 98765 43210"
                  disabled={sending}
                  autoComplete="tel"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-subject">
                  Subject{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Input
                  id="contact-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="How can we help?"
                  disabled={sending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-message">Message</Label>
                <Textarea
                  id="contact-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Tell us more about your question..."
                  rows={4}
                  disabled={sending}
                  required
                />
              </div>

              {(fieldError || submitError) && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {fieldError ?? submitError}
                  </AlertDescription>
                </Alert>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={sending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                  {sending ? (
                    <>
                      <Loader2 className="animate-spin" />
                      Sending...
                    </>
                  ) : (
                    "Send message"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
    </DialogContent>
  );
}
