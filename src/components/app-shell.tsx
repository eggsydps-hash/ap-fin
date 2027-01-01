"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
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
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/db/schema";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

interface SearchJobItem {
  id: string;
  title: string;
  code: string | null;
  clientName: string;
  clientColor: string;
  amountMinor: number;
  currency: Currency;
}

interface SearchClientItem {
  id: string;
  name: string;
  color: string;
  contact: string | null;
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);
  const [searchJobs, setSearchJobs] = useState<SearchJobItem[]>([]);
  const [searchClients, setSearchClients] = useState<SearchClientItem[]>([]);

  const navItems: NavItem[] = [
    { href: "/", label: "Overview", icon: LayoutDashboard },
    { href: "/unpaid", label: "Unpaid", icon: ClockAlert, badge: unpaidCount },
    { href: "/jobs", label: "Jobs", icon: Briefcase },
    { href: "/clients", label: "Clients", icon: Users },
    { href: "/import", label: "Import", icon: FileSpreadsheet },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    setSearchQuery("");
    if (searchLoaded || searchLoading) return;
    setSearchLoading(true);
    void Promise.all([
      fetch("/api/jobs").then((r) => (r.ok ? r.json() : { jobs: [] })),
      fetch("/api/clients").then((r) => (r.ok ? r.json() : { clients: [] })),
    ])
      .then(
        ([jobsData, clientsData]: [
          { jobs?: SearchJobItem[] },
          { clients?: SearchClientItem[] },
        ]) => {
          setSearchJobs(jobsData.jobs ?? []);
          setSearchClients(clientsData.clients ?? []);
          setSearchLoaded(true);
        },
      )
      .catch(() => {
        // Keep modal usable for page navigation even if fetch fails
      })
      .finally(() => {
        setSearchLoading(false);
      });
  }, [searchLoaded, searchLoading]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      } else if (event.key === "Escape") {
        setSearchOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openSearch]);

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = navItems.filter((item) =>
      !q ? true : item.label.toLowerCase().includes(q),
    );
    const clients = searchClients
      .filter((c) => {
        if (!q) return true;
        return `${c.name} ${c.contact ?? ""}`.toLowerCase().includes(q);
      })
      .slice(0, 5);
    const jobs = searchJobs
      .filter((j) => {
        if (!q) return true;
        return `${j.title} ${j.code ?? ""} ${j.clientName}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 6);
    return { pages, clients, jobs };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchClients, searchJobs, unpaidCount]);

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
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-border p-1.5 text-muted hover:text-foreground lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search jobs and clients"
              className="relative flex h-8 w-full max-w-xs items-center rounded-lg border border-border bg-surface-muted pl-8 pr-10 text-left text-[13px] text-muted/80 transition-colors hover:border-foreground/30"
            >
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <span className="truncate">Search jobs, clients…</span>
              <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-background px-1 text-[10px] font-medium text-muted sm:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href="/api/export/csv?dataset=jobs"
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-muted"
            >
              <Download className="h-3.5 w-3.5 text-muted" />
              <span className="hidden sm:inline">Export</span>
            </a>
            <Link
              href="/jobs?new=1"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add job</span>
              <span className="sm:hidden">Add</span>
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {/* Command search modal */}
      {searchOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-20"
          onClick={() => setSearchOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick search"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-background shadow-lg"
          >
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to a page, client, or job…"
                className="w-full bg-transparent text-[14px] text-foreground placeholder:text-muted/80 focus:outline-none"
              />
              {searchLoading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" />
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted hover:text-foreground"
                >
                  ESC
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto p-2 text-[13px]">
              {filteredSearch.pages.length > 0 ? (
                <div className="mb-2">
                  <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-muted">
                    Pages
                  </p>
                  {filteredSearch.pages.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-surface-muted"
                      >
                        <Icon className="h-4 w-4 text-muted" />
                        <span className="font-medium text-foreground">
                          {item.label}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}

              {filteredSearch.clients.length > 0 ? (
                <div className="mb-2">
                  <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-muted">
                    Clients
                  </p>
                  {filteredSearch.clients.map((c) => (
                    <Link
                      key={c.id}
                      href={`/clients/${c.id}`}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 hover:bg-surface-muted"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="truncate font-medium text-foreground">
                          {c.name}
                        </span>
                      </span>
                      {c.contact ? (
                        <span className="truncate text-[11px] text-muted">
                          {c.contact}
                        </span>
                      ) : null}
                    </Link>
                  ))}
                </div>
              ) : null}

              {filteredSearch.jobs.length > 0 ? (
                <div>
                  <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-muted">
                    Jobs
                  </p>
                  {filteredSearch.jobs.map((j) => (
                    <Link
                      key={j.id}
                      href="/jobs"
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 hover:bg-surface-muted"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {j.title}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {j.clientName}
                          {j.code ? ` · ${j.code}` : ""}
                        </p>
                      </div>
                      <span className="tabular-nums shrink-0 text-[12px] font-medium text-muted">
                        {formatMoney(j.amountMinor, j.currency)}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : null}

              {filteredSearch.pages.length === 0 &&
              filteredSearch.clients.length === 0 &&
              filteredSearch.jobs.length === 0 ? (
                <p className="px-3 py-6 text-center text-[13px] text-muted">
                  No results for &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
