"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  FileSpreadsheet,
  Activity,
  Sparkles,
  FileQuestion,
  ClipboardCheck,
  Award,
  Bug,
  FileText,
  Menu,
  X,
  LogOut,
  Search,
  KeyRound,
} from "lucide-react";
import type { Role } from "@prisma/client";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  phaseBadge?: string;
}

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  ADMIN: [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Users & CSV", href: "/admin/users", icon: Users, phaseBadge: "P2" },
    { label: "Courses", href: "/admin/courses", icon: BookOpen, phaseBadge: "P2" },
    { label: "Reports", href: "/admin/reports", icon: FileSpreadsheet, phaseBadge: "P2" },
    { label: "Activity Log", href: "/admin/activity", icon: Activity, phaseBadge: "P2" },
  ],
  INSTRUCTOR: [
    { label: "Overview", href: "/instructor", icon: LayoutDashboard },
    { label: "Materials", href: "/instructor/materials", icon: BookOpen, phaseBadge: "P2" },
    { label: "AI Question Studio", href: "/instructor/ai-studio", icon: Sparkles, phaseBadge: "P3" },
    { label: "Question Bank", href: "/instructor/questions", icon: FileQuestion, phaseBadge: "P3" },
    { label: "Assessments", href: "/instructor/assessments", icon: ClipboardCheck, phaseBadge: "P4" },
  ],
  STUDENT: [
    { label: "Dashboard", href: "/student", icon: LayoutDashboard },
    { label: "My Courses", href: "/student/courses", icon: BookOpen, phaseBadge: "P2" },
    { label: "Results", href: "/student/results", icon: ClipboardCheck, phaseBadge: "P4" },
    { label: "AI Debug Round", href: "/student/debug", icon: Bug, phaseBadge: "P6" },
    { label: "Resume Guidance", href: "/student/resume", icon: FileText, phaseBadge: "P6" },
    { label: "Certificates", href: "/student/certificates", icon: Award, phaseBadge: "P6" },
  ],
};

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  INSTRUCTOR: "Instructor",
  STUDENT: "Student",
};

export function DashboardShell({
  user,
  children,
}: {
  user: { name: string; email: string; role: Role };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchText, setSearchText] = useState("");

  const items = NAV_BY_ROLE[user.role];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
    return (
      <div className="flex h-full flex-col bg-[#0F2740] text-white">
        {/* Sidebar header uses text wordmark only — never place the dark/colored logo on navy */}
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#29ABE2] font-heading text-sm font-bold text-[#0F2740]">
              D
            </span>
            <div>
              <p className="font-heading text-sm font-semibold leading-tight tracking-wide text-white">
                DIGIT LMS
              </p>
              <p className="text-[11px] text-sky-200/80">{ROLE_LABEL[user.role]} Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 lg:hidden cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main">
          {items.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin" ||
              item.href === "/instructor" ||
              item.href === "/student"
                ? pathname === item.href
                : pathname.startsWith(item.href);

            // Upcoming-phase links stay clearly marked as coming next without broken 404s
            if (item.phaseBadge) {
              return (
                <div
                  key={item.href}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-white/55"
                  title={`Scheduled for ${item.phaseBadge}`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                    {item.phaseBadge}
                  </span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#0B6FA4] text-white shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-white/10 p-3">
          <Link
            href="/change-password"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/10 hover:text-white"
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            <span>Change Password</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-red-500/20 hover:text-red-100 cursor-pointer disabled:opacity-60"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{loggingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FB] lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        <SidebarContent />
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F2740]/60 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] shadow-xl">
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Light top bar — safe light background for official logo */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 shadow-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-2 text-[#0F2740] hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="shrink-0">
              <BrandLogo height={30} />
            </div>
          </div>

          <div className="hidden max-w-sm flex-1 md:block">
            <label className="relative block">
              <span className="sr-only">Search portal</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search courses, users, topics (active in Phase 2+)…"
                className="w-full rounded-lg border border-slate-200 bg-[#F5F8FB] py-1.5 pr-3 pl-9 text-sm text-[#0F2740] placeholder:text-slate-400 focus:border-[#29ABE2] focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="hidden text-right sm:block">
              <p className="max-w-[160px] truncate text-sm font-medium text-[#0F2740]">
                {user.name}
              </p>
              <p className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</p>
            </div>
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0B6FA4] text-sm font-semibold text-white"
              title={`${user.name} (${user.email})`}
            >
              {user.name.slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
