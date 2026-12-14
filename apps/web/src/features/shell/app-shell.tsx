"use client";

import type { Me } from "@goliveboard/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import {
  CalendarDays,
  ChartColumn,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  Lock,
  type LucideIcon,
  Menu as MenuIcon,
  ScrollText,
  ShieldCheck,
  Users,
  Webhook,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";

import { DemoGuideDrawer } from "../onboarding/demo-guide";
import { DemoGuideControlProvider } from "./demo-guide-control";
import { MeProvider } from "./me-context";

export function AppShell({
  me,
  children,
}: Readonly<{ me: Me; children: ReactNode }>) {
  const router = useRouter();
  const pathname = usePathname();
  // On an event's pages a phone shows the work first, with less space
  // above it (the first-use report, December 2026: the operations room's
  // heading was 645 px down on a 390 px phone).
  const compact = isEventPage(pathname);
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  // Whatever opened the guide gets focus back when it closes.
  const guideOpener = useRef<HTMLElement | null>(null);
  const openGuide = () => {
    guideOpener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setGuideOpen(true);
  };
  const [switching, setSwitching] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  /**
   * The page's content is hidden while switching, so nothing can fetch for
   * the old workspace in the meantime; requests already in flight are
   * cancelled, and every cached answer is dropped once the session has
   * moved. The server then renders the page for the new workspace.
   */
  async function switchTo(workspaceId: string) {
    setSwitching(true);
    try {
      await queryClient.cancelQueries();
      await api("/me/active-workspace", {
        method: "PUT",
        body: { workspaceId },
      });
      queryClient.clear();
      startRefresh(() => {
        router.refresh();
      });
    } catch {
      toast.error("Could not switch workspace. Please try again.");
    } finally {
      setSwitching(false);
    }
  }

  async function signOut() {
    await api("/auth/sign-out", { method: "POST" }).catch(() => undefined);
    router.replace("/sign-in");
    router.refresh();
  }

  const demo = me.activeWorkspace.isDemo;
  const role = ROLE_LABELS[me.activeWorkspace.role];
  const workspaceName = me.activeWorkspace.workspaceName;
  const title = pageTitle(pathname);
  const closeMenu = () => {
    setMenuOpen(false);
  };

  const groups: {
    label: string;
    links: { href: string; label: string; icon: LucideIcon }[];
  }[] = [
    {
      label: "Workspace",
      links: [
        { href: "/events", label: "Events", icon: CalendarDays },
        { href: "/reports", label: "Reports", icon: ChartColumn },
        { href: "/audit", label: "Audit trail", icon: ScrollText },
      ],
    },
    {
      label: "Settings",
      links: [
        { href: "/settings/team", label: "Team", icon: Users },
        // The demo has no account of its own (FR-AUTH-6).
        ...(demo
          ? []
          : [
              {
                href: "/settings/account",
                label: "Account security",
                icon: Lock,
              },
            ]),
        // Webhooks are the Owners' alone, in the API too.
        ...(me.activeWorkspace.role === "OWNER"
          ? [
              {
                href: "/settings/integrations",
                label: "Integrations",
                icon: Webhook,
              },
            ]
          : []),
        // The deployment's platform admin only (FR-ADM-1).
        ...(me.platformAdmin
          ? [
              {
                href: "/admin/invites",
                label: "Invite codes",
                icon: ShieldCheck,
              },
            ]
          : []),
      ],
    },
  ];

  const navLink = (link: { href: string; label: string; icon: LucideIcon }) => {
    const current = isCurrent(pathname, link.href);
    const Icon = link.icon;
    return (
      <li key={link.href}>
        <Link
          href={link.href}
          onClick={closeMenu}
          aria-current={current ? "page" : undefined}
          className={cn(
            "flex min-h-10 items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-sm font-[630]",
            current
              ? "bg-accent text-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
              : "text-muted-foreground hover:bg-canvas hover:text-foreground",
          )}
        >
          <Icon
            aria-hidden="true"
            className="size-4.5 shrink-0"
            strokeWidth={1.75}
          />
          {link.label}
        </Link>
      </li>
    );
  };

  const guide = demo ? (
    <DemoGuideDrawer
      open={guideOpen}
      onOpenChange={setGuideOpen}
      opener={guideOpener}
    />
  ) : null;
  // The operations room is a room of its own, the whole width, dark, with
  // its own bar (the design package's ops room): no sidebar or top bar.
  if (isRoom(pathname)) {
    return (
      <MeProvider value={me}>
        <DemoGuideControlProvider value={demo ? openGuide : undefined}>
          <main
            id="content"
            tabIndex={-1}
            key={me.activeWorkspace.workspaceId}
            className="min-h-dvh min-w-0 outline-none"
          >
            {switching || refreshing ? (
              <p role="status">Switching workspace…</p>
            ) : (
              children
            )}
          </main>
          {guide}
        </DemoGuideControlProvider>
      </MeProvider>
    );
  }
  return (
    <MeProvider value={me}>
      <DemoGuideControlProvider value={demo ? openGuide : undefined}>
        {/* First on the page for keyboard users: past the navigation in one
            key (WCAG 2.4.1). Hidden until focused. */}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-background focus:px-3 focus:py-2 focus:ring-3 focus:ring-ring/50"
        >
          Skip to content
        </a>
        {/* The design package's shell (docs/design/ui-rebuild): a sidebar of
            224 px (196 px from 1150 px down) beside a top bar; at 850 px and
            below, the top bar alone, with the navigation behind Menu, on
            every page, so the page itself comes first. */}
        <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] content-start bg-canvas min-[851px]:grid-cols-[196px_minmax(0,1fr)] min-[851px]:grid-rows-[auto_1fr] min-[1151px]:grid-cols-[224px_minmax(0,1fr)]">
          <header className="flex min-h-16 min-w-0 items-center gap-3 border-b max-[400px]:gap-2 max-[400px]:px-3 bg-card px-4 min-[851px]:col-start-2 min-[851px]:row-start-1 min-[851px]:px-6 min-[1151px]:px-8">
            <Button
              variant="outline"
              size="icon"
              className="min-[851px]:hidden"
              aria-label="Menu"
              aria-expanded={menuOpen}
              aria-controls="workspace-navigation"
              onClick={() => {
                setMenuOpen(!menuOpen);
              }}
            >
              <MenuIcon aria-hidden="true" />
            </Button>
            <Link
              href="/events"
              className="flex shrink-0 items-center gap-2 font-bold min-[851px]:hidden"
            >
              <Logo className="size-7" />
              <span className="max-[400px]:sr-only">GoLiveBoard</span>
            </Link>
            <nav
              aria-label="Breadcrumb"
              className="hidden min-w-0 min-[851px]:block"
            >
              <ol className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
                <li className="truncate">{workspaceName}</li>
                {title === undefined ? null : (
                  <>
                    <li aria-hidden="true">
                      <ChevronRight className="size-3.5" />
                    </li>
                    <li
                      aria-current="page"
                      className="truncate text-foreground"
                    >
                      {title}
                    </li>
                  </>
                )}
              </ol>
            </nav>
            <div className="ml-auto flex min-w-0 items-center gap-2 max-[400px]:gap-1.5">
              {demo ? (
                <>
                  <DemoPill />
                  <Button
                    variant="outline"
                    size="sm"
                    // Two lines on the smallest phones, as the package draws
                    // it, so the bar never pushes the page sideways (CI's
                    // Linux fonts ran 6 px past 320).
                    className="max-[400px]:w-[3.75rem] max-[400px]:px-2 max-[400px]:text-center max-[400px]:leading-tight max-[400px]:whitespace-normal"
                    onClick={openGuide}
                  >
                    <CircleHelp
                      aria-hidden="true"
                      className="max-[400px]:hidden"
                    />
                    Demo guide
                  </Button>
                </>
              ) : null}
              <span className="hidden text-xs text-muted-foreground min-[1151px]:inline">
                {role}
              </span>
            </div>
          </header>
          <aside
            id="workspace-navigation"
            aria-label="Workspace"
            className={cn(
              "min-w-0 flex-col gap-5 border-b bg-card px-3.5 py-4 min-[851px]:sticky min-[851px]:top-0 min-[851px]:col-start-1 min-[851px]:row-span-2 min-[851px]:row-start-1 min-[851px]:flex min-[851px]:h-dvh min-[851px]:self-start min-[851px]:overflow-y-auto min-[851px]:border-r min-[851px]:border-b-0 min-[851px]:py-5",
              menuOpen ? "flex" : "hidden",
            )}
          >
            <Link
              href="/events"
              className="hidden items-center gap-2.5 px-1.5 text-lg font-bold tracking-tight min-[851px]:flex"
            >
              <Logo className="size-8" />
              GoLiveBoard
            </Link>
            <div className="relative grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-lg border bg-card p-2.5 focus-within:ring-3 focus-within:ring-ring/50 hover:bg-canvas">
              <span
                aria-hidden="true"
                className="row-span-2 flex size-8 items-center justify-center rounded-[6px] bg-accent text-xs font-bold text-accent-foreground"
              >
                {initials(workspaceName)}
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  {/* The name includes the visible text (WCAG 2.5.3), so voice
                      users can say what they see: the button holds the
                      workspace's name and nothing else; it covers the box. */}
                  <button
                    type="button"
                    className="col-start-2 row-start-1 line-clamp-2 rounded-sm text-left text-sm leading-snug font-[650] break-words outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50"
                    aria-label={`Switch workspace: ${workspaceName}`}
                  >
                    {workspaceName}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
                  {me.memberships.map((membership) => (
                    <DropdownMenuItem
                      key={membership.workspaceId}
                      disabled={
                        membership.workspaceId ===
                        me.activeWorkspace.workspaceId
                      }
                      onSelect={() => void switchTo(membership.workspaceId)}
                    >
                      {membership.workspaceName}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <ChevronsUpDown
                aria-hidden="true"
                className="col-start-3 row-span-2 row-start-1 size-4 text-muted-foreground"
              />
              <span className="col-start-2 row-start-2 truncate text-xs text-muted-foreground">
                {demo ? "Shared demo" : `Your role: ${role}`}
              </span>
            </div>
            <nav aria-label="Main" className="flex flex-1 flex-col gap-4">
              {groups.map((group) => (
                <div key={group.label}>
                  <p className="eyebrow px-2.5 pb-1.5">{group.label}</p>
                  <ul className="grid gap-0.5">{group.links.map(navLink)}</ul>
                </div>
              ))}
              <ul className="mt-auto grid gap-0.5">
                {navLink({
                  href: "/help",
                  label: "Help and features",
                  icon: CircleHelp,
                })}
              </ul>
            </nav>
            <div className="relative flex items-center gap-2.5 rounded-lg border-t px-2 pt-3 focus-within:ring-3 focus-within:ring-ring/50">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground"
              >
                {initials(me.user.name)}
              </span>
              <span className="grid min-w-0 flex-1">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="truncate rounded-sm text-left text-sm font-[650] outline-none after:absolute after:inset-0 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {me.user.name}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel className="font-normal text-muted-foreground">
                      {me.user.email}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {demo ? null : (
                      <DropdownMenuItem asChild>
                        <Link href="/settings/account">Account</Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => void signOut()}>
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <span className="truncate text-xs text-muted-foreground">
                  {role}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
            </div>
          </aside>
          {/* Keyed by workspace: nothing from the previous one survives a switch. */}
          <main
            id="content"
            tabIndex={-1}
            key={me.activeWorkspace.workspaceId}
            className={cn(
              "mx-auto w-full max-w-[1500px] min-w-0 px-8 py-8 min-[851px]:col-start-2 min-[851px]:row-start-2 max-[1150px]:px-6 max-[850px]:px-4 max-[850px]:py-5",
              compact && "max-[850px]:py-3",
            )}
          >
            {switching || refreshing ? (
              <p role="status">Switching workspace…</p>
            ) : (
              children
            )}
          </main>
        </div>
        {guide}
      </DemoGuideControlProvider>
    </MeProvider>
  );
}

/**
 * The demo's mark in the top bar (the design package's "Demo · 03:00 UK"):
 * short on screen, the whole sentence for a screen reader; the Events page
 * says it in full.
 */
export function DemoPill() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-warning-soft px-2 py-[3px] text-[11px] font-bold whitespace-nowrap text-warning max-[400px]:px-1.5 max-[400px]:text-[10px]">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      <span aria-hidden="true">Demo · 03:00 UK</span>
      <span className="sr-only">
        A shared demo workspace, reset daily at 03:00 UK time
      </span>
    </span>
  );
}

/** The operations room's page: a room of its own, without the shell. */
export function isRoom(pathname: string): boolean {
  return /^\/events\/[^/]+\/live\/?$/.test(pathname);
}

/** The page's name in the breadcrumb, from its path. */
export function pageTitle(pathname: string): string | undefined {
  if (pathname === "/events") return "Events";
  if (pathname === "/events/new") return "New event";
  const event = /^\/events\/[^/]+(?:\/(live|report|audit))?$/.exec(pathname);
  if (event !== null) {
    return EVENT_PAGES[event[1] ?? ""];
  }
  return WORKSPACE_PAGES[pathname];
}

const EVENT_PAGES: Readonly<Record<string, string>> = {
  "": "Launch Control",
  live: "Operations room",
  report: "Report",
  audit: "Audit trail",
};

const WORKSPACE_PAGES: Readonly<Record<string, string>> = {
  "/reports": "Reports",
  "/audit": "Audit trail",
  "/settings/team": "Team",
  "/settings/account": "Account security",
  "/settings/integrations": "Integrations",
  "/help": "Help and features",
  "/admin/invites": "Invite codes",
};

const ROLE_LABELS: Readonly<Record<Me["activeWorkspace"]["role"], string>> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  ANALYST: "Analyst",
};

/**
 * Whether the path is one of an event's pages: Launch Control, the
 * operations room, the report or the event's audit trail.
 */
export function isEventPage(pathname: string): boolean {
  return (
    /^\/events\/[^/]+(\/(live|report|audit))?$/.test(pathname) &&
    pathname !== "/events/new"
  );
}

/** Whether a link is for the page shown, or a page below it. */
export function isCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** "Ada Lovelace" → "AL": two letters at most. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.slice(0, 1).toUpperCase())
    .join("");
}
