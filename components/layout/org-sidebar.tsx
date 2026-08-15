"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export type OrgNavItem = {
  label: string;
  href: string;
};

export type OrgNavGroup = {
  label: string;
  items: OrgNavItem[];
};

type OrgSidebarProps = {
  orgId: string;
  groups: OrgNavGroup[];
};

export function OrgSidebar({ orgId, groups }: OrgSidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 border-b border-zinc-800 pb-4 md:w-52 md:border-b-0 md:border-r md:pb-0 md:pr-4">
      <nav className="space-y-4">
        {groups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== `/organizations/${orgId}` &&
                    pathname.startsWith(item.href));
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "block rounded-md px-2 py-1.5 text-sm transition-colors",
                        active
                          ? "bg-zinc-900 text-zinc-100"
                          : "text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-200"
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function buildOrgNavGroups(orgId: string): OrgNavGroup[] {
  const base = `/organizations/${orgId}`;
  return [
    {
      label: "Overview",
      items: [{ label: "Dashboard", href: base }],
    },
    {
      label: "Knowledge Base",
      items: [
        { label: "Pages", href: `${base}/knowledge` },
        { label: "Imports", href: `${base}/imports` },
        { label: "FAQs", href: `${base}/faqs` },
        { label: "KB Insights", href: `${base}/analytics/knowledge` },
      ],
    },
    {
      label: "Conversations",
      items: [
        { label: "Chat tester", href: `${base}/chat` },
        { label: "History", href: `${base}/conversations` },
        { label: "Visitors", href: `${base}/visitors` },
      ],
    },
    {
      label: "Leads",
      items: [
        { label: "Lead intelligence", href: `${base}/analytics/qualification` },
        { label: "Insights", href: `${base}/analytics/insights` },
      ],
    },
    {
      label: "Widget",
      items: [{ label: "Customization", href: `${base}/widget` }],
    },
    {
      label: "Settings",
      items: [
        { label: "Org settings", href: `${base}/settings` },
        { label: "Team", href: `${base}/team` },
        { label: "Integrations", href: `${base}/settings/integrations` },
        { label: "Geo analytics", href: `${base}/analytics` },
      ],
    },
  ];
}
