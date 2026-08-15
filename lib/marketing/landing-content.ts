import type { LucideIcon } from "lucide-react";
import {
  Bot,
  Cloud,
  Code2,
  FileText,
  Globe,
  Key,
  Languages,
  Layers,
  MessageSquare,
  Palette,
  Quote,
  Sparkles,
  Terminal,
  Users,
  Webhook,
} from "lucide-react";

export type WorkflowStep = {
  step: number;
  title: string;
  description: string;
};

export type FeatureItem = {
  icon: LucideIcon;
  title: string;
  description: string;
  highlighted?: boolean;
};

export type FeatureGroup = {
  id: string;
  title: string;
  subtitle: string;
  features: FeatureItem[];
};

export type UseCaseItem = {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
};

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: 1,
    title: "Create account",
    description: "Sign up with email or OAuth and start your free trial.",
  },
  {
    step: 2,
    title: "Create organization",
    description: "Set up your chatbot workspace with one click.",
  },
  {
    step: 3,
    title: "Import website",
    description: "Paste a URL — Firecrawl crawls and stores your pages.",
  },
  {
    step: 4,
    title: "Index & embed",
    description: "Content is chunked, embedded, and ready for RAG search.",
  },
  {
    step: 5,
    title: "Generate FAQs",
    description: "AI creates up to 50 FAQs from your knowledge base.",
  },
  {
    step: 6,
    title: "Customize widget",
    description: "Theme, welcome message, and embed snippet in minutes.",
  },
  {
    step: 7,
    title: "Go live",
    description: "Visitors chat on your site with cited, grounded answers.",
  },
];

export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: "knowledge",
    title: "Knowledge & AI",
    subtitle: "Import, index, and answer from your content",
    features: [
      {
        icon: Globe,
        title: "Website import",
        description:
          "Crawl entire sites with Firecrawl. Pages are stored as markdown and indexed for search.",
        highlighted: true,
      },
      {
        icon: Layers,
        title: "RAG knowledge base",
        description:
          "Vector search over your content powers accurate, context-aware chat responses.",
      },
      {
        icon: FileText,
        title: "AI FAQ generator",
        description:
          "Generate up to 50 FAQs from imported content. Publish as widget chips.",
      },
      {
        icon: Sparkles,
        title: "Grounded answers",
        description:
          "Gemini generates replies strictly from your sources — with citation links.",
      },
      {
        icon: Quote,
        title: "Source citations",
        description: "Every answer links back to the page it came from.",
      },
      {
        icon: Languages,
        title: "Multilingual",
        description:
          "English, Hindi, and Hinglish — detected automatically from the question.",
      },
    ],
  },
  {
    id: "deploy",
    title: "Deploy & customize",
    subtitle: "Widget, preview, and embed on any site",
    features: [
      {
        icon: Palette,
        title: "Widget customization",
        description:
          "Themes, icons, welcome message, and white-label footer on Agency plans.",
      },
      {
        icon: Bot,
        title: "Chat tester",
        description:
          "Preview the live widget experience inside your dashboard before embedding.",
      },
      {
        icon: Webhook,
        title: "Contact fallback",
        description:
          "When the bot cannot answer, visitors see contact details extracted from your KB.",
      },
    ],
  },
  {
    id: "teams",
    title: "Teams & billing",
    subtitle: "Collaboration, plans, and API access",
    features: [
      {
        icon: Users,
        title: "Team invites",
        description:
          "Invite members by email with owner, admin, or member roles.",
      },
      {
        icon: Key,
        title: "BYOK support",
        description:
          "Bring your own Gemini API key on BYOK plans. Keys encrypted at rest.",
      },
      {
        icon: Cloud,
        title: "Managed AI",
        description:
          "No API keys needed — platform handles Gemini and Firecrawl for you.",
      },
      {
        icon: Code2,
        title: "REST API (Agency)",
        description:
          "Bearer tokens with read and chat scopes. Rate-limited per token and org.",
      },
      {
        icon: MessageSquare,
        title: "Usage & billing",
        description:
          "Plans with message limits, credits, crawls, and Razorpay checkout built in.",
      },
    ],
  },
];

export const EMBED_FEATURE: FeatureItem = {
  icon: Terminal,
  title: "One-line embed",
  description:
    "Add a single script tag with your org ID and widget key. Works on any website.",
};

/** @deprecated Use FEATURE_GROUPS — flat list for backward compatibility */
export const FEATURES: FeatureItem[] = FEATURE_GROUPS.flatMap(
  (group) => group.features
).concat(EMBED_FEATURE);

export const USE_CASES: UseCaseItem[] = [
  {
    icon: Cloud,
    title: "Managed plans",
    subtitle: "For teams who want it simple",
    description:
      "Platform-hosted Gemini and Firecrawl. Import your site, customize the widget, and deploy — no API keys required.",
    highlights: [
      "Starter & Growth tiers",
      "Credits + usage meters",
      "Team collaboration",
    ],
  },
  {
    icon: Key,
    title: "BYOK plans",
    subtitle: "For developers & cost control",
    description:
      "Supply your own Gemini API key. You control AI spend while SnapBot handles crawl, RAG, and the widget.",
    highlights: [
      "Encrypted key storage",
      "Same dashboard features",
      "Onboarding key setup",
    ],
  },
  {
    icon: Code2,
    title: "Agency plan",
    subtitle: "For agencies & integrators",
    description:
      "REST API access, white-label widget branding, and higher limits for client deployments.",
    highlights: [
      "Bearer API tokens",
      "White-label footer",
      "read + chat scopes",
    ],
  },
];

export const SOCIAL_PROOF = {
  audiences: ["SaaS", "Agencies", "Startups", "E-commerce", "Education", "Support Teams"],
  testimonials: [
    {
      quote: "We had a support bot live in under an hour.",
      author: "SaaS founder",
    },
    {
      quote: "Our agency clients love the one-script embed.",
      author: "Agency owner",
    },
    {
      quote: "FAQ generation alone saved us days of work.",
      author: "Support lead",
    },
  ],
};

export function getWidgetEmbedSnippet(appUrl: string): string {
  return `<script
  src="${appUrl}/widget.js"
  defer
  data-org-id="YOUR_ORG_ID"
  data-widget-key="YOUR_WIDGET_KEY"
></script>`;
}
