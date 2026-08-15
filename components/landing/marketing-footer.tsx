import Link from "next/link";
import { BotIcon } from "lucide-react";

import { ContactHelpButton } from "@/components/contact/contact-help-button";
import { GitHubIcon, LinkedInIcon } from "@/components/landing/social-icons";
import {
  ENGINEER_NAME,
  SOCIAL_LINKS,
} from "@/lib/marketing/social-links";

type MarketingFooterProps = {
  userEmail?: string | null;
  userName?: string | null;
};

const PRODUCT_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#workflow", label: "How it works" },
  { href: "/#demo", label: "Demo" },
  { href: "/#pricing", label: "Pricing" },
];

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
];

export function MarketingFooter({
  userEmail,
  userName,
}: MarketingFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t bg-card">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold tracking-tight"
            >
              <BotIcon className="size-5 text-primary" />
              <span>SnapBot</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">
              Train an AI chatbot from your website. Import content, generate
              FAQs, and embed anywhere.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <a
                href={SOCIAL_LINKS.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub profile"
                className="rounded-lg p-1.5 transition-transform hover:scale-110"
              >
                <GitHubIcon />
              </a>
              <a
                href={SOCIAL_LINKS.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn profile"
                className="rounded-lg p-1.5 transition-transform hover:scale-110"
              >
                <LinkedInIcon />
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Product</h3>
            <ul className="mt-4 space-y-2.5">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Legal</h3>
            <ul className="mt-4 space-y-2.5">
              {LEGAL_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Contact</h3>
            <ContactHelpButton
              footer
              defaultEmail={userEmail ?? undefined}
              defaultName={userName ?? undefined}
            />
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-8 text-sm text-muted-foreground sm:flex-row">
          <p>SnapBot © {year}</p>
          <p>
            Engineered by{" "}
            <span className="font-semibold text-foreground">{ENGINEER_NAME}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
