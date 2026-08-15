import Link from "next/link";
import { BotIcon, Quote } from "lucide-react";

export function AuthBrandPanel() {
  return (
    <div className="relative hidden flex-col justify-between overflow-hidden bg-muted/30 p-8 lg:flex lg:w-1/2 lg:p-12">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-purple-300/10"
        aria-hidden
      />
      <Link href="/" className="relative flex items-center gap-2 font-semibold">
        <BotIcon className="size-5 text-primary" />
        SnapBot
      </Link>

      <div className="relative space-y-6">
        <div>
          <h2 className="gradient-text text-2xl font-semibold tracking-tight">
            Train an AI chatbot from your website
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Crawl your site, build a knowledge base, generate FAQs, and embed a
            chat widget — all in minutes.
          </p>
        </div>

        <ul className="space-y-3 text-sm">
          {[
            "Import any website with one URL",
            "RAG-powered answers from your content",
            "Embeddable widget with one script tag",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2 text-muted-foreground">
              <span className="size-1.5 rounded-full bg-primary" />
              {item}
            </li>
          ))}
        </ul>

        <blockquote className="rounded-lg border border-primary/10 bg-background/60 p-4 backdrop-blur-sm">
          <Quote className="mb-2 size-4 text-primary/70" />
          <p className="text-sm text-muted-foreground">
            &ldquo;We had a support chatbot live in under an hour — no engineering
            sprint required.&rdquo;
          </p>
          <footer className="mt-2 text-xs font-medium">— SaaS founder</footer>
        </blockquote>
      </div>

      <p className="relative text-xs text-muted-foreground">
        © {new Date().getFullYear()} SnapBot
      </p>
    </div>
  );
}
