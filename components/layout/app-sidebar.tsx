"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  BotIcon,
  Building2,
  ChevronsUpDown,
  CircleDollarSign,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Search,
  Settings,
  SlidersHorizontal,
  User,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { logoutAction } from "@/lib/actions/auth";
import { ClientOnly } from "@/components/auth/client-only";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type SidebarProject = {
  id: string;
  name: string;
  analyticsEnabled: boolean;
};

type NavLeaf = { label: string; href: string };

type NavSection = {
  label: string;
  icon: LucideIcon;
  href: string;
  /** Sub-pages shown under the section. */
  children?: NavLeaf[];
  muted?: boolean;
  hint?: string;
};

export type AppSidebarProps = {
  projects: SidebarProject[];
  isAdmin: boolean;
  userEmail: string;
  userName?: string | null;
  onNavigate?: () => void;
};

/** The project id in the current path, if any. */
function currentProjectId(pathname: string): string | null {
  const match = pathname.match(/^\/organizations\/([0-9a-f-]{36})(?:\/|$)/i);
  return match ? match[1] : null;
}

export function projectSections(project: SidebarProject): NavSection[] {
  const base = `/organizations/${project.id}`;
  return [
    { label: "Overview", icon: LayoutDashboard, href: base },
    {
      label: "Knowledge",
      icon: BookOpen,
      href: `${base}/imports`,
      children: [
        { label: "Sources", href: `${base}/imports` },
        { label: "Pages", href: `${base}/knowledge` },
        { label: "FAQs", href: `${base}/faqs` },
      ],
    },
    {
      label: "Assistant",
      icon: BotIcon,
      href: `${base}/assistant`,
      children: [
        { label: "Behaviour", href: `${base}/assistant` },
        { label: "Contact and leads", href: `${base}/assistant/contact` },
        { label: "Test chat", href: `${base}/chat` },
      ],
    },
    {
      label: "Widget",
      icon: MessageSquareText,
      href: `${base}/widget`,
      children: [
        { label: "Appearance", href: `${base}/widget` },
        { label: "Install", href: `${base}/integration` },
      ],
    },
    project.analyticsEnabled
      ? {
          label: "Insights",
          icon: BarChart3,
          href: `${base}/conversations`,
          children: [
            { label: "Conversations", href: `${base}/conversations` },
            { label: "Visitors", href: `${base}/visitors` },
            { label: "Leads", href: `${base}/analytics/qualification` },
            { label: "Lead insights", href: `${base}/analytics/insights` },
            { label: "Geo", href: `${base}/analytics` },
            { label: "Knowledge gaps", href: `${base}/analytics/knowledge` },
          ],
        }
      : {
          label: "Insights",
          icon: BarChart3,
          href: `${base}/insights`,
          muted: true,
          hint: "off",
        },
    { label: "AI spend", icon: CircleDollarSign, href: `${base}/spend` },
    { label: "Settings", icon: Settings, href: `${base}/settings` },
  ];
}

const WORKSPACE: NavSection[] = [
  { label: "All projects", icon: Building2, href: "/organizations" },
  { label: "Search knowledge", icon: Search, href: "/knowledge" },
];

const ADMIN: NavSection[] = [
  { label: "Team", icon: Users, href: "/admin/team" },
  {
    label: "AI and keys",
    icon: KeyRound,
    href: "/admin/ai",
    children: [
      { label: "Providers and model", href: "/admin/ai" },
      { label: "Reply defaults", href: "/admin/ai/replies" },
    ],
  },
  { label: "Platform", icon: SlidersHorizontal, href: "/admin/platform" },
];

/** Exact match, or a deeper page of this one (not of a sibling). */
function isActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SectionLink({
  section,
  pathname,
  exactRoot,
  onNavigate,
}: {
  section: NavSection;
  pathname: string;
  exactRoot?: string;
  onNavigate?: () => void;
}) {
  const Icon = section.icon;
  const leaves = section.children ?? [];
  // A leaf is active on its own page; the overview root only matches exactly.
  const activeLeaf = leaves
    .filter((leaf) => isActive(pathname, leaf.href, leaf.href === exactRoot))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const sectionActive = leaves.length
    ? Boolean(activeLeaf)
    : isActive(pathname, section.href, section.href === exactRoot);

  return (
    <li>
      <Link
        href={section.href}
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
          sectionActive && !leaves.length
            ? "bg-muted font-medium text-foreground"
            : section.muted
              ? "text-muted-foreground/70 hover:bg-muted/50"
              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          sectionActive && leaves.length > 0 && "font-medium text-foreground"
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="flex-1 truncate">{section.label}</span>
        {section.hint && (
          <span className="rounded bg-muted px-1.5 text-[11px] text-muted-foreground">
            {section.hint}
          </span>
        )}
      </Link>
      {leaves.length > 0 && sectionActive && (
        <ul className="mt-0.5 space-y-0.5 border-l pl-2 ml-4">
          {leaves.map((leaf) => (
            <li key={leaf.href}>
              <Link
                href={leaf.href}
                onClick={onNavigate}
                className={cn(
                  "block rounded-md px-2 py-1 text-sm transition-colors",
                  leaf === activeLeaf
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                )}
              >
                {leaf.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <p className="px-2 pb-1 pt-4 text-[11px] text-muted-foreground">{children}</p>;
}

function ProjectSwitcher({
  projects,
  current,
  onNavigate,
}: {
  projects: SidebarProject[];
  current: SidebarProject | null;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="outline-none"
        render={
          <Button variant="outline" className="h-auto w-full justify-start gap-2 px-2 py-2" />
        }
      >
        <Building2 className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex-1 truncate text-left text-sm font-medium">
          {current?.name ?? "Choose a project"}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Projects</DropdownMenuLabel>
          {projects.map((project) => (
            <DropdownMenuItem
              key={project.id}
              onClick={() => {
                onNavigate?.();
                router.push(`/organizations/${project.id}`);
              }}
              className={cn(project.id === current?.id && "font-medium")}
            >
              {project.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => {
            onNavigate?.();
            router.push("/organizations");
          }}
        >
          All projects
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountMenu({ userEmail, userName }: { userEmail: string; userName?: string | null }) {
  const initials = (userName || userEmail)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-w-0 items-center gap-2">
      <ClientOnly fallback={<div className="h-9 flex-1" />}>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="outline-none"
            render={<Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-2 px-2 py-1.5" />}
          >
            <Avatar className="size-7">
              <AvatarFallback className="text-[11px]">{initials}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate text-left text-sm">
              {userName || userEmail}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              nativeButton={false}
              render={<Link href="/settings/profile" className="flex w-full items-center gap-2" />}
            >
              <User className="size-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <form action={logoutAction} className="contents">
              <DropdownMenuItem
                variant="destructive"
                nativeButton
                render={<button type="submit" className="flex w-full items-center gap-2" />}
              >
                <LogOut className="size-4" />
                Sign out
              </DropdownMenuItem>
            </form>
          </DropdownMenuContent>
        </DropdownMenu>
      </ClientOnly>
      <ThemeToggle />
    </div>
  );
}

/** The one navigation for the whole app: project, workspace, admin, account. */
export function AppSidebar({ projects, isAdmin, userEmail, userName, onNavigate }: AppSidebarProps) {
  const pathname = usePathname();
  const currentId = currentProjectId(pathname);
  const current = projects.find((project) => project.id === currentId) ?? null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-2 pb-3 font-semibold">
        <BotIcon className="size-5 text-primary" />
        SnapBot
      </div>
      <ProjectSwitcher projects={projects} current={current} onNavigate={onNavigate} />

      <nav className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {current && (
          <ul className="space-y-0.5 pt-2">
            {projectSections(current).map((section) => (
              <SectionLink
                key={section.label}
                section={section}
                pathname={pathname}
                exactRoot={`/organizations/${current.id}`}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        )}

        <GroupLabel>Workspace</GroupLabel>
        <ul className="space-y-0.5">
          {WORKSPACE.map((section) => (
            <SectionLink
              key={section.href}
              section={section}
              pathname={pathname}
              exactRoot="/organizations"
              onNavigate={onNavigate}
            />
          ))}
        </ul>

        {isAdmin && (
          <>
            <GroupLabel>Admin</GroupLabel>
            <ul className="space-y-0.5">
              {ADMIN.map((section) => (
                <SectionLink
                  key={section.href}
                  section={section}
                  pathname={pathname}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </>
        )}
      </nav>

      <div className="border-t pt-3">
        <AccountMenu userEmail={userEmail} userName={userName} />
      </div>
    </div>
  );
}
