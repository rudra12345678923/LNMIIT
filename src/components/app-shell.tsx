"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Award, ClipboardCheck, GraduationCap, MessageSquareText, BookOpen, BriefcaseBusiness, Cable, CalendarDays, ClipboardList, FolderKanban, LineChart, ListChecks, Menu, MessageCircle, Network, PenTool, Puzzle, Sparkles, Users, Workflow, HeartHandshake, type LucideIcon } from "lucide-react";
import { signOutState, useApp } from "@/components/providers";
import type { Role } from "@/lib/types";
import { Logo } from "@/components/logo";
import { AccountMenu } from "@/components/account-menu";
import { NotificationBell } from "@/components/notifications";

// Navigation is data-driven: new modules (timetable, notices, exams…) are one
// entry here plus a page.
type NavItem = { href: string; label: string; icon: LucideIcon; roles: Role[] };
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Workspace",
    items: [
      { href: "/", label: "Ask", icon: MessageCircle, roles: ["student", "faculty"] },
      { href: "/plan", label: "My plan", icon: ListChecks, roles: ["student"] },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, roles: ["student", "faculty"] },
      { href: "/workspaces", label: "Workspaces", icon: FolderKanban, roles: ["student", "faculty"] },
      { href: "/classrooms", label: "Classrooms", icon: Users, roles: ["student", "faculty"] },
    ],
  },
  {
    section: "Learning",
    items: [
      { href: "/tutor", label: "Course tutor", icon: GraduationCap, roles: ["student"] },
      { href: "/attendance", label: "Attendance", icon: ClipboardCheck, roles: ["student"] },
      { href: "/progress", label: "My progress", icon: LineChart, roles: ["student"] },
      { href: "/feedback", label: "Course feedback", icon: MessageSquareText, roles: ["student"] },
      { href: "/mentors", label: "Find a mentor", icon: Sparkles, roles: ["student"] },
    ],
  },
  {
    section: "Teaching",
    items: [
      { href: "/teaching", label: "Teaching studio", icon: PenTool, roles: ["faculty"] },
      { href: "/attendance", label: "Attendance", icon: ClipboardCheck, roles: ["faculty"] },
      { href: "/progress", label: "Student progress", icon: LineChart, roles: ["faculty"] },
      { href: "/tutor", label: "Student doubts", icon: GraduationCap, roles: ["faculty"] },
      { href: "/accreditation", label: "Accreditation", icon: Award, roles: ["faculty"] },
      { href: "/mentoring", label: "Mentoring", icon: HeartHandshake, roles: ["faculty"] },
      { href: "/placement", label: "Placement assistant", icon: BriefcaseBusiness, roles: ["faculty"] },
      { href: "/faculty", label: "Course forms", icon: ClipboardList, roles: ["faculty"] },
    ],
  },
  {
    section: "Library",
    items: [
      { href: "/courses", label: "Courses", icon: BookOpen, roles: ["student", "faculty"] },
      { href: "/knowledge", label: "Knowledge graph", icon: Network, roles: ["student", "faculty"] },
    ],
  },
  {
    section: "Customize",
    items: [
      { href: "/automations", label: "Automations", icon: Workflow, roles: ["student", "faculty"] },
      { href: "/connectors", label: "Connectors", icon: Cable, roles: ["student", "faculty"] },
      { href: "/plugins", label: "Plugins", icon: Puzzle, roles: ["student", "faculty"] },
    ],
  },
];

export function Wordmark({ className, subtitle }: { className?: string; subtitle?: boolean }) {
  return (
    <Link href="/" aria-label="LNMIIT home" className={clsx("inline-block", className)}>
      <Logo subtitle={subtitle} />
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { ready, signedIn } = useApp();
  useEffect(() => setOpen(false), [pathname]);

  // Everything except the sign-in page needs a signed-in student or faculty member.
  const isLogin = pathname === "/login";
  useEffect(() => {
    if (!ready || signedIn || isLogin) return;
    if (signOutState.onPurpose) return; // the account menu is already on its way to /login
    // Keep the query too, so a scanned attendance link still works after signing in.
    const next = pathname && pathname !== "/" ? pathname + window.location.search : "";
    router.replace(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }, [ready, signedIn, isLogin, pathname, router]);

  if (isLogin) return <>{children}</>;
  if (!ready || !signedIn) return <div className="h-dvh bg-canvas" />;

  return (
    <div className="flex h-dvh gap-3 overflow-hidden bg-canvas p-0 lg:p-3">
      <aside className="panel no-print hidden w-[252px] shrink-0 rounded-2xl lg:flex">
        <Sidebar />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="panel absolute inset-y-2 left-2 flex w-[264px] rounded-2xl animate-rise">
            <Sidebar />
          </aside>
        </div>
      )}

      <div className="panel flex min-w-0 flex-1 flex-col overflow-hidden lg:rounded-2xl">
        <header className="no-print flex h-14 shrink-0 items-center justify-between border-b border-line px-4 lg:hidden">
          <Wordmark />
          <span className="ml-auto mr-1"><NotificationBell align="right" /></span>
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="grid size-9 place-items-center rounded-xl text-ink-2 hover:bg-sunken">
            <Menu className="size-5" />
          </button>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</main>
      </div>
    </div>
  );
}

function Sidebar() {
  const pathname = usePathname();
  const { role } = useApp();

  return (
    <div className="flex w-full flex-col p-3">
      <div className="flex items-start justify-between px-2 pb-2 pt-2">
        <Wordmark subtitle />
        <NotificationBell />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
      {NAV.filter(({ items }) => items.some((n) => n.roles.includes(role))).map(({ section, items }) => (
        <div key={section} className="mt-4">
          <p className="px-3 pb-1.5 text-[11.5px] font-medium text-muted">{section}</p>
          <nav className="flex flex-col gap-0.5">
            {items.filter((n) => n.roles.includes(role)).map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={clsx(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors",
                    active ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-2 hover:bg-sunken hover:text-ink",
                  )}
                >
                  <Icon className="size-[18px]" strokeWidth={active ? 2.1 : 1.8} />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
      </div>

      <AccountMenu />
    </div>
  );
}
