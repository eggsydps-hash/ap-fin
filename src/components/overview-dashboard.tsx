"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ClockAlert,
  LineChart as LineChartIcon,
  Loader2,
  Pencil,
  PieChart as PieChartIcon,
  Table as TableIcon,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { JobEditModal } from "@/components/job-edit-modal";
import {
  ClientIncomeBarChart,
  IncomeOverTimeChart,
  IncomeShareDonut,
} from "@/components/overview-charts";
import { UnpaidView } from "@/components/unpaid-view";
import { JOB_TYPES } from "@/db/schema";
import {
  DATE_PRESETS,
  DATE_PRESET_LABELS,
  GRANULARITIES,
  OVERVIEW_TABS,
  type OverviewAnalytics,
  type OverviewFilters,
  type OverviewTab,
} from "@/lib/analytics";
import { getTodayIsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { ClientWithStats, JobWithDerived } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface OverviewDashboardProps {
  analytics: OverviewAnalytics;
  filters: OverviewFilters;
  allJobs: JobWithDerived[];
  allClients: ClientWithStats[];
  dbConfigured: boolean;
}

const TAB_LABELS: Record<OverviewTab, string> = {
  income: "Income",
  unpaid: "Unpaid",
  clients: "Clients",
};

function formatDeltaBadge(
  deltaPct: number | null,
  invertMeaning: boolean,
): { text: string; className: string } | null {
  if (deltaPct === null) return null;
  const sign = deltaPct > 0 ? "+" : "";
  const text = `${sign}${deltaPct.toFixed(1)}%`;
  if (deltaPct === 0) {
    return { text, className: "text-muted" };
  }
  const isPositiveMove = deltaPct > 0;
  const isGood = invertMeaning ? !isPositiveMove : isPositiveMove;
  return {
    text,
    className: isGood ? "text-positive" : "text-negative",
  };
}

export function OverviewDashboard({
  analytics,
  filters,
  allJobs,
  allClients,
  dbConfigured,
}: OverviewDashboardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [trendMode, setTrendMode] = useState<"chart" | "table">("chart");
  const [shareMode, setShareMode] = useState<"client" | "type">("client");
  const [amountMode, setAmountMode] = useState<"gross" | "net">("gross");
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [editingJob, setEditingJob] = useState<JobWithDerived | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateQuery(patch: Record<string, string | null>) {
    const params = new URLSearchParams();
    const current: Record<string, string | null> = {
      tab: filters.tab !== "income" ? filters.tab : null,
      range: filters.range !== "12m" ? filters.range : null,
      from: filters.range === "custom" ? filters.fromIso : null,
      to: filters.range === "custom" ? filters.toIso : null,
      granularity: filters.granularity !== "month" ? filters.granularity : null,
      client: filters.clientId !== "all" ? filters.clientId : null,
      type: filters.jobType !== "all" ? filters.jobType : null,
      currency: filters.currency !== "all" ? filters.currency : null,
    };

    const merged = { ...current, ...patch };
    for (const [key, value] of Object.entries(merged)) {
      if (value) params.set(key, value);
    }

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  async function handleMarkPaid(job: JobWithDerived) {
    setError(null);
    setBusyJobId(job.id);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          amountMinor: job.derived.outstandingMinor,
          feeMinor: 0,
          paidAt: getTodayIsoDate(),
          fxRateToVnd: job.fxRateToVnd,
          method: "Manual",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to mark job as paid.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while recording payment.");
    } finally {
      setBusyJobId(null);
    }
  }

  const currency = analytics.displayCurrency;
  const activeReceivedKpi =
    amountMode === "net" ? analytics.kpis.netReceived : analytics.kpis.received;
  const kpiCards = [
    {
      label: amountMode === "net" ? "Received (Net)" : "Received (Gross)",
      value: formatMoney(activeReceivedKpi.valueMinor, currency),
      delta: formatDeltaBadge(activeReceivedKpi.deltaPct, false),
      note:
        amountMode === "net"
          ? `Gross ${formatMoney(analytics.kpis.received.valueMinor, currency)} · Fees ${formatMoney(analytics.feesMinor, currency)}`
          : `Net ${formatMoney(analytics.kpis.netReceived.valueMinor, currency)} · Fees ${formatMoney(analytics.feesMinor, currency)}`,
    },
    {
      label: "Billed",
      value: formatMoney(analytics.kpis.billed.valueMinor, currency),
      delta: formatDeltaBadge(analytics.kpis.billed.deltaPct, false),
      note: `By job date · ${analytics.jobCountInPeriod} job${analytics.jobCountInPeriod === 1 ? "" : "s"}`,
    },
    {
      label: "Outstanding",
      value: formatMoney(analytics.kpis.outstanding.valueMinor, currency),
      delta: formatDeltaBadge(analytics.kpis.outstanding.deltaPct, true),
      note: "Excludes cancelled jobs",
    },
    {
      label: "Overdue",
      value: formatMoney(analytics.kpis.overdue.valueMinor, currency),
      delta: formatDeltaBadge(analytics.kpis.overdue.deltaPct, true),
      note: `${analytics.overdueJobs.length} past due date`,
      highlightNegative: analytics.kpis.overdue.valueMinor > 0,
    },
  ];

  const barChartData =
    amountMode === "net"
      ? analytics.incomeByClientTop8.map((row) => ({
          ...row,
          receivedMinor: row.netReceivedMinor,
          sharePct: row.netSharePct,
        }))
      : analytics.incomeByClientTop8;

  const lineChartData =
    amountMode === "net"
      ? analytics.timeSeries.map((pt) => ({
          ...pt,
          amountMinor: pt.netAmountMinor,
        }))
      : analytics.timeSeries;

  const rawShareSlices =
    shareMode === "client" ? analytics.shareByClient : analytics.shareByType;
  const shareSlices =
    amountMode === "net"
      ? rawShareSlices.map((s) => ({
          ...s,
          valueMinor: s.netValueMinor,
          sharePct: s.netSharePct,
        }))
      : rawShareSlices;

  return (
    <div>
      {/* Tabs row */}
      <div className="border-b border-border px-4 lg:px-6">
        <div className="flex items-center gap-6 overflow-x-auto">
          {OVERVIEW_TABS.map((tab) => {
            const active = filters.tab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() =>
                  updateQuery({ tab: tab === "income" ? null : tab })
                }
                className={cn(
                  "shrink-0 border-b-2 py-3 text-[13px] font-medium transition-colors",
                  active
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted hover:text-foreground",
                )}
              >
                {TAB_LABELS[tab]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5 lg:px-6">
        <select
          value={filters.range}
          onChange={(e) => {
            const nextRange = e.target.value;
            if (nextRange === "custom") {
              updateQuery({
                range: "custom",
                from: filters.fromIso ?? getTodayIsoDate(),
                to: filters.toIso ?? getTodayIsoDate(),
              });
            } else {
              updateQuery({
                range: nextRange === "12m" ? null : nextRange,
                from: null,
                to: null,
              });
            }
          }}
          aria-label="Date range"
          className="h-8 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium"
        >
          {DATE_PRESETS.map((preset) => (
            <option key={preset} value={preset}>
              {DATE_PRESET_LABELS[preset]}
            </option>
          ))}
        </select>

        {filters.range === "custom" ? (
          <>
            <input
              type="date"
              value={filters.fromIso ?? ""}
              onChange={(e) =>
                updateQuery({ range: "custom", from: e.target.value || null })
              }
              aria-label="Start date"
              className="tabular-nums h-8 rounded-lg border border-border bg-background px-2 text-[12px]"
            />
            <span className="text-[12px] text-muted">→</span>
            <input
              type="date"
              value={filters.toIso ?? ""}
              onChange={(e) =>
                updateQuery({ range: "custom", to: e.target.value || null })
              }
              aria-label="End date"
              className="tabular-nums h-8 rounded-lg border border-border bg-background px-2 text-[12px]"
            />
          </>
        ) : null}

        <select
          value={filters.granularity}
          onChange={(e) =>
            updateQuery({
              granularity:
                e.target.value === "month" ? null : e.target.value,
            })
          }
          aria-label="Granularity"
          className="h-8 rounded-lg border border-border bg-background px-2.5 text-[12px]"
        >
          {GRANULARITIES.map((g) => (
            <option key={g} value={g}>
              {g === "day" ? "Daily" : g === "week" ? "Weekly" : "Monthly"}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <select
            value={filters.clientId}
            onChange={(e) =>
              updateQuery({
                client: e.target.value === "all" ? null : e.target.value,
              })
            }
            aria-label="Client filter"
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-[12px]"
          >
            <option value="all">All clients</option>
            {allClients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={filters.jobType}
            onChange={(e) =>
              updateQuery({
                type: e.target.value === "all" ? null : e.target.value,
              })
            }
            aria-label="Job type filter"
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-[12px]"
          >
            <option value="all">All job types</option>
            {JOB_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div
            className="inline-flex h-8 items-center rounded-lg border border-border bg-background p-0.5 text-[12px] font-medium"
            role="group"
            aria-label="Received amount mode"
          >
            <button
              type="button"
              onClick={() => setAmountMode("gross")}
              className={cn(
                "h-full rounded-md px-2.5 transition-colors",
                amountMode === "gross"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              Gross
            </button>
            <button
              type="button"
              onClick={() => setAmountMode("net")}
              className={cn(
                "h-full rounded-md px-2.5 transition-colors",
                amountMode === "net"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              Net
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-5 p-4 lg:p-6">
        {!dbConfigured ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
            <strong>DATABASE_URL</strong> is not configured yet. Connect Neon
            Postgres to load live financial analytics.
          </div>
        ) : allJobs.length === 0 ? (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface-muted px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-[15px] font-semibold text-foreground">
                No jobs recorded yet
              </h1>
              <p className="text-[13px] text-muted">
                Import your Excel workbook or add your first job to populate the
                dashboard.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/jobs"
                className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-[13px] font-medium text-foreground hover:bg-surface-muted"
              >
                Add job
              </Link>
              <Link
                href="/import"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:opacity-90"
              >
                Import Excel
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-negative/25 bg-negative/5 px-4 py-3 text-[13px] text-negative"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {filters.tab === "unpaid" ? (
          <UnpaidView
            initialJobs={analytics.filteredJobs}
            dbConfigured={dbConfigured}
            hideHeader
            initialClientId={filters.clientId}
            clients={allClients.map((c) => ({ id: c.id, name: c.name }))}
          />
        ) : null}

        {filters.tab === "clients" ? (
          <DashboardCard
            icon={<Trophy className="h-4 w-4" />}
            title="Client ranking"
            subtitle={`Received (${analytics.rangeLabel}), share %, unpaid, avg days`}
            footerLeft={`Showing ${analytics.clientRanking.length} client(s)`}
            footerHref="/clients"
            footerLabel="Open directory"
          >
            {analytics.clientRanking.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
                No client activity matches the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-border text-[12px] text-muted">
                    <tr>
                      <th className="py-2 pr-3 font-medium">#</th>
                      <th className="py-2 pr-3 font-medium">Client</th>
                      <th className="py-2 pr-3 text-right font-medium">
                        {amountMode === "net" ? "Net received" : "Gross received"}
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Share %
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Unpaid
                      </th>
                      <th className="py-2 text-right font-medium">
                        Avg days
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {analytics.clientRanking.map((row, idx) => (
                      <tr key={row.clientId} className="hover:bg-surface-muted/50">
                        <td className="tabular-nums py-2.5 pr-3 text-muted">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/clients/${row.clientId}`}
                            className="inline-flex items-center gap-2 font-medium text-foreground hover:underline"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                            {row.name}
                          </Link>
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right font-medium">
                          {formatMoney(
                            amountMode === "net"
                              ? row.netReceivedMinor
                              : row.receivedMinor,
                            currency,
                          )}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                          {(amountMode === "net"
                            ? row.netSharePct
                            : row.sharePct
                          ).toFixed(1)}
                          %
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right">
                          <span
                            className={
                              row.unpaidMinor > 0
                                ? "font-medium text-negative"
                                : "text-muted"
                            }
                          >
                            {formatMoney(row.unpaidMinor, currency)}
                          </span>
                        </td>
                        <td className="tabular-nums py-2.5 text-right text-muted">
                          {row.avgDaysToPay !== null
                            ? `${row.avgDaysToPay}d`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DashboardCard>
        ) : null}

        {filters.tab === "income" ? (
          <>
            {/* KPI Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpiCards.map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl border border-border bg-background px-5 py-4"
                >
                  <p className="text-[12px] font-medium text-muted">
                    {kpi.label}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                    <p
                      className={cn(
                        "tabular-nums text-[24px] font-semibold tracking-tight",
                        kpi.highlightNegative
                          ? "text-negative"
                          : "text-foreground",
                      )}
                    >
                      {kpi.value}
                    </p>
                    {kpi.delta ? (
                      <span
                        className={cn(
                          "tabular-nums text-[12px] font-semibold",
                          kpi.delta.className,
                        )}
                      >
                        {kpi.delta.text}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[12px] text-muted">{kpi.note}</p>
                </div>
              ))}
            </div>

            {/* Top 2-col row */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <DashboardCard
                icon={<BarChart3 className="h-4 w-4" />}
                title="Income by client"
                subtitle={`Top 8 clients · ${amountMode === "net" ? "Net" : "Gross"}`}
                tooltip="Payments received (by paid_at) grouped by client for the selected period."
                footerLeft={`Showing data for ${analytics.rangeLabel}`}
                footerHref="/clients"
              >
                <ClientIncomeBarChart
                  data={barChartData}
                  currency={currency}
                />
              </DashboardCard>

              <DashboardCard
                icon={<Trophy className="h-4 w-4" />}
                title="Client ranking"
                subtitle={`${amountMode === "net" ? "Net" : "Gross"}, share %, unpaid, avg days`}
                tooltip="Clients ranked by payments received during the selected period."
                footerLeft={`Showing ${analytics.clientRanking.length} client(s)`}
                footerHref="/clients"
              >
                {analytics.clientRanking.length === 0 ? (
                  <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
                    No client activity in this period.
                  </div>
                ) : (
                  <div className="max-h-56 overflow-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead className="sticky top-0 border-b border-border bg-background text-muted">
                        <tr>
                          <th className="py-1.5 pr-2 font-medium">#</th>
                          <th className="py-1.5 pr-2 font-medium">Client</th>
                          <th className="py-1.5 pr-2 text-right font-medium">
                            Received
                          </th>
                          <th className="py-1.5 pr-2 text-right font-medium">
                            Share
                          </th>
                          <th className="py-1.5 pr-2 text-right font-medium">
                            Unpaid
                          </th>
                          <th className="py-1.5 text-right font-medium">
                            Days
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {analytics.clientRanking.slice(0, 8).map((row, idx) => (
                          <tr
                            key={row.clientId}
                            className="hover:bg-surface-muted/50"
                          >
                            <td className="tabular-nums py-2 pr-2 text-muted">
                              {idx + 1}
                            </td>
                            <td className="py-2 pr-2">
                              <Link
                                href={`/clients/${row.clientId}`}
                                className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                              >
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: row.color }}
                                />
                                <span className="max-w-[110px] truncate">
                                  {row.name}
                                </span>
                              </Link>
                            </td>
                            <td className="tabular-nums py-2 pr-2 text-right font-medium">
                              {formatMoney(
                                amountMode === "net"
                                  ? row.netReceivedMinor
                                  : row.receivedMinor,
                                currency,
                              )}
                            </td>
                            <td className="tabular-nums py-2 pr-2 text-right text-muted">
                              {(amountMode === "net"
                                ? row.netSharePct
                                : row.sharePct
                              ).toFixed(1)}
                              %
                            </td>
                            <td className="tabular-nums py-2 pr-2 text-right">
                              <span
                                className={
                                  row.unpaidMinor > 0
                                    ? "font-medium text-negative"
                                    : "text-muted"
                                }
                              >
                                {formatMoney(row.unpaidMinor, currency)}
                              </span>
                            </td>
                            <td className="tabular-nums py-2 text-right text-muted">
                              {row.avgDaysToPay !== null
                                ? `${row.avgDaysToPay}d`
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </DashboardCard>
            </div>

            {/* Bottom 2-col row */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <DashboardCard
                icon={<TrendingUp className="h-4 w-4" />}
                title="Income over time"
                subtitle={`By payment date · ${amountMode === "net" ? "Net" : "Gross"}`}
                tooltip="Total payments received grouped by payment date (paid_at)."
                headerRight={
                  <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
                    <button
                      type="button"
                      onClick={() => setTrendMode("chart")}
                      aria-label="Line chart view"
                      className={cn(
                        "rounded-md p-1 transition-colors",
                        trendMode === "chart"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted hover:text-foreground",
                      )}
                    >
                      <LineChartIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrendMode("table")}
                      aria-label="Table view"
                      className={cn(
                        "rounded-md p-1 transition-colors",
                        trendMode === "table"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted hover:text-foreground",
                      )}
                    >
                      <TableIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                }
                footerLeft={`${analytics.rangeLabel} · Asia/Ho_Chi_Minh`}
                footerHref="/jobs"
              >
                <div className="mb-3 flex flex-wrap items-baseline gap-2">
                  <p className="tabular-nums text-[22px] font-semibold tracking-tight text-foreground">
                    {formatMoney(activeReceivedKpi.valueMinor, currency)}
                  </p>
                  {(() => {
                    const badge = formatDeltaBadge(
                      activeReceivedKpi.deltaPct,
                      false,
                    );
                    return badge ? (
                      <span
                        className={cn(
                          "tabular-nums text-[12px] font-semibold",
                          badge.className,
                        )}
                      >
                        {badge.text} vs prev
                      </span>
                    ) : null;
                  })()}
                </div>

                {trendMode === "chart" ? (
                  <IncomeOverTimeChart
                    data={lineChartData}
                    currency={currency}
                  />
                ) : analytics.timeSeries.length === 0 ? (
                  <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
                    No payment data for this period.
                  </div>
                ) : (
                  <div className="max-h-56 overflow-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead className="sticky top-0 border-b border-border bg-background text-muted">
                        <tr>
                          <th className="py-1.5 pr-3 font-medium">Period</th>
                          <th className="py-1.5 pr-3 text-right font-medium">
                            Payments
                          </th>
                          <th className="py-1.5 text-right font-medium">
                            Received
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {analytics.timeSeries.map((pt) => (
                          <tr key={pt.bucket}>
                            <td className="tabular-nums py-2 pr-3 font-medium">
                              {pt.label}
                            </td>
                            <td className="tabular-nums py-2 pr-3 text-right text-muted">
                              {pt.paymentCount}
                            </td>
                            <td className="tabular-nums py-2 text-right font-medium">
                              {formatMoney(
                                amountMode === "net"
                                  ? pt.netAmountMinor
                                  : pt.amountMinor,
                                currency,
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </DashboardCard>

              <DashboardCard
                icon={<PieChartIcon className="h-4 w-4" />}
                title="Income share"
                subtitle={
                  shareMode === "client" ? "By client" : "By job type"
                }
                tooltip="Proportion of payments received in the selected period."
                headerRight={
                  <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setShareMode("client")}
                      className={cn(
                        "rounded-md px-2 py-0.5 transition-colors",
                        shareMode === "client"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted hover:text-foreground",
                      )}
                    >
                      Client
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareMode("type")}
                      className={cn(
                        "rounded-md px-2 py-0.5 transition-colors",
                        shareMode === "type"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted hover:text-foreground",
                      )}
                    >
                      Type
                    </button>
                  </div>
                }
                footerLeft={`Received share across ${shareSlices.length} group(s)`}
                footerHref="/clients"
              >
                <IncomeShareDonut data={shareSlices} currency={currency} />
              </DashboardCard>
            </div>

            {/* Overdue jobs full-width card */}
            <DashboardCard
              icon={<ClockAlert className="h-4 w-4" />}
              title="Overdue jobs"
              subtitle="Oldest due date first"
              footerLeft={`${analytics.overdueJobs.length} overdue job(s)`}
              footerHref="/unpaid"
            >
              {analytics.overdueJobs.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
                  No overdue jobs right now.
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {analytics.overdueJobs.slice(0, 6).map((job) => {
                    const isBusy = busyJobId === job.id;
                    return (
                      <div
                        key={job.id}
                        className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/clients/${job.clientId}`}
                              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground hover:underline"
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: job.clientColor }}
                              />
                              {job.clientName}
                            </Link>
                            <span className="text-[13px] text-muted">·</span>
                            <span className="truncate text-[13px] text-foreground">
                              {job.title}
                            </span>
                            <span className="rounded-md bg-negative/10 px-1.5 py-0.5 text-[11px] font-medium text-negative">
                              {job.derived.daysOverdue}d late
                            </span>
                          </div>
                          <p className="tabular-nums mt-0.5 text-[12px] text-muted">
                            Due {job.dueDate ?? "—"}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 sm:justify-end">
                          <span className="tabular-nums text-[14px] font-semibold text-foreground">
                            {formatMoney(
                              job.derived.outstandingMinor,
                              job.currency,
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingJob(job)}
                            disabled={isBusy}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5 text-muted" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(job)}
                            disabled={isBusy}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            Mark paid
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </DashboardCard>
          </>
        ) : null}
      </div>

      {editingJob ? (
        <JobEditModal
          key={editingJob.id}
          job={editingJob}
          clients={allClients.map((c) => ({ id: c.id, name: c.name }))}
          onClose={() => setEditingJob(null)}
          onSaved={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
