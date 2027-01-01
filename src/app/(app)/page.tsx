import Link from "next/link";
import {
  BarChart3,
  ClockAlert,
  PieChart,
  TrendingUp,
  Trophy,
  ArrowRight,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";

const TABS = [
  { id: "income", label: "Income", active: true },
  { id: "unpaid", label: "Unpaid", active: false, href: "/unpaid" },
  { id: "clients", label: "Clients", active: false, href: "/clients" },
];

const KPIS = [
  { label: "Received", value: "$0.00", note: "By payment date" },
  { label: "Billed", value: "$0.00", note: "By job date" },
  { label: "Outstanding", value: "$0.00", note: "Excludes cancelled" },
  { label: "Overdue", value: "$0.00", note: "Past due date" },
];

export default function OverviewPage() {
  return (
    <div>
      {/* Tabs row */}
      <div className="border-b border-border px-4 lg:px-6">
        <div className="flex items-center gap-6">
          {TABS.map((tab) =>
            tab.href ? (
              <Link
                key={tab.id}
                href={tab.href}
                className="border-b-2 border-transparent py-3 text-[13px] font-medium text-muted transition-colors hover:text-foreground"
              >
                {tab.label}
              </Link>
            ) : (
              <span
                key={tab.id}
                className="border-b-2 border-foreground py-3 text-[13px] font-medium text-foreground"
              >
                {tab.label}
              </span>
            ),
          )}
        </div>
      </div>

      <div className="space-y-5 p-4 lg:p-6">
        {/* Welcome banner before first import */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface-muted px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-[15px] font-semibold text-foreground">
              Your dashboard shell is ready
            </h1>
            <p className="text-[13px] text-muted">
              Phase 1 (scaffold, schema, auth, and shell) is in place. Next up:
              Phase 2 Excel import wizard to load your data.
            </p>
          </div>
          <Link
            href="/import"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:opacity-90"
          >
            Go to Import
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {KPIS.map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-border bg-background px-5 py-4"
            >
              <p className="text-[12px] font-medium text-muted">{kpi.label}</p>
              <p className="tabular-nums mt-1.5 text-[24px] font-semibold tracking-tight text-foreground">
                {kpi.value}
              </p>
              <p className="mt-1 text-[12px] text-muted">{kpi.note}</p>
            </div>
          ))}
        </div>

        {/* Top 2-col widgets */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DashboardCard
            icon={<BarChart3 className="h-4 w-4" />}
            title="Income by client"
            subtitle="Top 8 clients"
            tooltip="Payments received grouped by client for the selected period."
            footerLeft="No payments imported yet"
            footerHref="/clients"
          >
            <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
              Bar chart populates in Phase 5
            </div>
          </DashboardCard>

          <DashboardCard
            icon={<Trophy className="h-4 w-4" />}
            title="Client ranking"
            subtitle="Received, share %, unpaid, avg days"
            tooltip="Clients ranked by total payments received."
            footerLeft="Showing 0 clients"
            footerHref="/clients"
          >
            <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
              Ranking table populates in Phase 5
            </div>
          </DashboardCard>
        </div>

        {/* Bottom 2-col widgets */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DashboardCard
            icon={<TrendingUp className="h-4 w-4" />}
            title="Income over time"
            subtitle="By payment date"
            tooltip="Total received income trend with line/table toggle."
            footerLeft="Timezone: Asia/Ho_Chi_Minh"
            footerHref="/jobs"
          >
            <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
              Line chart populates in Phase 5
            </div>
          </DashboardCard>

          <DashboardCard
            icon={<PieChart className="h-4 w-4" />}
            title="Income share"
            subtitle="By client or job type"
            tooltip="Proportion of total received income."
            footerLeft="Ready for USD & VND totals"
            footerHref="/clients"
          >
            <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
              Donut chart populates in Phase 5
            </div>
          </DashboardCard>
        </div>

        {/* Overdue full-width card */}
        <DashboardCard
          icon={<ClockAlert className="h-4 w-4" />}
          title="Overdue jobs"
          subtitle="Oldest unpaid first"
          footerLeft="0 overdue jobs"
          footerHref="/unpaid"
        >
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
            No overdue jobs yet.
          </div>
        </DashboardCard>
      </div>
    </div>
  );
}
