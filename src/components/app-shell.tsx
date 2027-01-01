"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ClockAlert,
  Briefcase,
  Users,
  FileSpreadsheet,
  Settings,
  Search,
  Plus,
  Download,
  LogOut,
  Menu,
  X,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

interface AppShellProps {
  children: ReactNode;
  unpaidCount?: number;
  workspaceName?: string;
}

export function AppShell({
  children,
  unpaidCount = 0,
  workspaceName = "AP Fin",
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems: NavItem[] = [
    { href: "/", label: "Overview", icon: LayoutDashboard },
    { href: "/unpaid", label: "Unpaid", icon: ClockAlert, badge: unpaidCount },
    { href: "/jobs", label: "Jobs", icon: Briefcase },
    { href: "/clients", label: "Clients", icon: Users },
    { href: "/import", label: "Import", icon: FileSpreadsheet },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  function isActive(href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-14 items-center justify-between px-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wallet className="h-3.5 w-3.5" />
          </div>
          <span className="text-[14px] font-semibold tracking-tight text-foreground">
            {workspaceName}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-muted hover:bg-border/50 hover:text-foreground lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pt-2">
        <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
          Workspace
        </p>
        <nav className="space-y-0.5" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-[#E7E5E4]/80 text-foreground"
                    : "text-muted hover:bg-[#E7E5E4]/40 hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      active ? "text-foreground" : "text-muted",
                    )}
                  />
                  {item.label}
                </span>
                {typeof item.badge === "number" && item.badge > 0 ? (
                  <span className="tabular-nums rounded-md bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground ring-1 ring-border">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto border-t border-border p-3">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-[#E7E5E4]/40 hover:text-foreground disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          {loggingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-[232px] shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            className="fixed inset-0 bg-black/25"
            aria-label="Close menu backdrop"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[232px] border-r border-border bg-sidebar">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-border p-1.5 text-muted hover:text-foreground lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="relative hidden w-full max-w-xs sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                readOnly
                placeholder="Search jobs, clients…"
                aria-label="Search jobs and clients"
                className="h-8 w-full rounded-lg border border-border bg-surface-muted pl-8 pr-10 text-[13px] text-foreground placeholder:text-muted/80 focus:outline-none"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-background px-1 text-[10px] font-medium text-muted">
                ⌘K
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/settings"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-muted"
            >
              <Download className="h-3.5 w-3.5 text-muted" />
              <span className="hidden sm:inline">Export</span>
            </Link>
            <Link
              href="/jobs"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add job</span>
            </Link>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
