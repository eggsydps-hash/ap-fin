import { z } from "zod";
import type { Currency } from "@/db/schema";
import { CHART_COLORS } from "./colors";
import { addDays, diffDays, getMonthBounds, getTodayIsoDate } from "./dates";
import { toVndMinorUnits } from "./money";
import type { ClientWithStats, JobWithDerived } from "./queries";
import { derivePaymentState } from "./status";
import { computeUnpaidSummary } from "./unpaid";

export const OVERVIEW_TABS = ["income", "unpaid", "clients"] as const;
export type OverviewTab = (typeof OVERVIEW_TABS)[number];

export const DATE_PRESETS = [
  "7d",
  "30d",
  "this_month",
  "90d",
  "this_year",
  "12m",
  "all",
  "custom",
] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const GRANULARITIES = ["day", "week", "month"] as const;
export type Granularity = (typeof GRANULARITIES)[number];

export const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  this_month: "This month",
  "90d": "Last 90 days",
  this_year: "This year",
  "12m": "Last 12 months",
  all: "All time",
  custom: "Custom range",
};

export interface OverviewFilters {
  tab: OverviewTab;
  range: DatePreset;
  fromIso: string | null;
  toIso: string | null;
  granularity: Granularity;
  clientId: string;
  jobType: string;
  currency: "all" | Currency;
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const rawParamsSchema = z.object({
  tab: z.enum(OVERVIEW_TABS).optional(),
  range: z.enum(DATE_PRESETS).optional(),
  from: z.string().regex(isoDateRegex).optional(),
  to: z.string().regex(isoDateRegex).optional(),
  granularity: z.enum(GRANULARITIES).optional(),
  client: z.string().min(1).max(100).optional(),
  type: z.string().min(1).max(100).optional(),
  currency: z.enum(["all", "USD", "VND"]).optional(),
});

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

export function resolvePresetRange(
  range: DatePreset,
  todayIso: string,
  customFrom?: string,
  customTo?: string,
): { fromIso: string | null; toIso: string | null } {
  switch (range) {
    case "7d":
      return { fromIso: addDays(todayIso, -6), toIso: todayIso };
    case "30d":
      return { fromIso: addDays(todayIso, -29), toIso: todayIso };
    case "this_month": {
      const bounds = getMonthBounds(todayIso);
      return { fromIso: bounds.start, toIso: todayIso };
    }
    case "90d":
      return { fromIso: addDays(todayIso, -89), toIso: todayIso };
    case "this_year":
      return { fromIso: `${todayIso.slice(0, 4)}-01-01`, toIso: todayIso };
    case "12m":
      return { fromIso: addDays(todayIso, -364), toIso: todayIso };
    case "custom": {
      if (customFrom && customTo && customFrom <= customTo) {
        return { fromIso: customFrom, toIso: customTo };
      }
      if (customFrom && !customTo) {
        return { fromIso: customFrom, toIso: todayIso };
      }
      return { fromIso: addDays(todayIso, -364), toIso: todayIso };
    }
    case "all":
      return { fromIso: null, toIso: null };
  }
}

export function parseOverviewFilters(
  rawSearchParams: Record<string, string | string[] | undefined>,
  todayIso: string = getTodayIsoDate(),
): OverviewFilters {
  const candidate = {
    tab: firstParam(rawSearchParams.tab),
    range: firstParam(rawSearchParams.range),
    from: firstParam(rawSearchParams.from),
    to: firstParam(rawSearchParams.to),
    granularity: firstParam(rawSearchParams.granularity),
    client: firstParam(rawSearchParams.client),
    type: firstParam(rawSearchParams.type),
    currency: firstParam(rawSearchParams.currency),
  };

  const tab = rawParamsSchema.shape.tab.safeParse(candidate.tab);
  const range = rawParamsSchema.shape.range.safeParse(candidate.range);
  const from = rawParamsSchema.shape.from.safeParse(candidate.from);
  const to = rawParamsSchema.shape.to.safeParse(candidate.to);
  const granularity = rawParamsSchema.shape.granularity.safeParse(
    candidate.granularity,
  );
  const client = rawParamsSchema.shape.client.safeParse(candidate.client);
  const type = rawParamsSchema.shape.type.safeParse(candidate.type);
  const currency = rawParamsSchema.shape.currency.safeParse(candidate.currency);

  const resolvedRange: DatePreset = range.success && range.data ? range.data : "12m";
  const { fromIso, toIso } = resolvePresetRange(
    resolvedRange,
    todayIso,
    from.success ? from.data : undefined,
    to.success ? to.data : undefined,
  );

  return {
    tab: tab.success && tab.data ? tab.data : "income",
    range: resolvedRange,
    fromIso,
    toIso,
    granularity:
      granularity.success && granularity.data ? granularity.data : "month",
    clientId: client.success && client.data ? client.data : "all",
    jobType: type.success && type.data ? type.data : "all",
    currency: currency.success && currency.data ? currency.data : "all",
  };
}

/**
 * Computes the immediately preceding period with the exact same inclusive day count.
 */
export function computePreviousPeriod(
  fromIso: string,
  toIso: string,
): { prevFrom: string; prevTo: string } {
  const spanDays = Math.max(1, diffDays(fromIso, toIso) + 1);
  const prevTo = addDays(fromIso, -1);
  const prevFrom = addDays(prevTo, -(spanDays - 1));
  return { prevFrom, prevTo };
}

function isInRange(
  isoDate: string,
  fromIso: string | null,
  toIso: string | null,
): boolean {
  if (fromIso && isoDate < fromIso) return false;
  if (toIso && isoDate > toIso) return false;
  return true;
}

function toDisplayMinor(
  amountMinor: number,
  sourceCurrency: Currency,
  fxRateToVnd: number,
  displayCurrency: Currency,
): number {
  if (displayCurrency === "USD") {
    return sourceCurrency === "USD" ? amountMinor : 0;
  }
  return toVndMinorUnits(amountMinor, sourceCurrency, fxRateToVnd);
}

function computeDeltaPct(
  current: number,
  previous: number | null,
): number | null {
  if (previous === null || previous === 0) return null;
  const raw = ((current - previous) / previous) * 100;
  return Math.round(raw * 10) / 10;
}

function getIsoWeekStart(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const d = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const offset = day === 0 ? -6 : 1 - day; // Monday start
  return addDays(isoDate, offset);
}

function formatBucketLabel(bucket: string, granularity: Granularity): string {
  if (granularity === "month") {
    const [year, month] = bucket.split("-");
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const mIdx = Number(month) - 1;
    return `${months[mIdx] ?? month} ${String(year ?? "").slice(2)}`;
  }
  // day / week: MM/DD
  const [, month, day] = bucket.split("-");
  return `${month}/${day}`;
}

export interface KpiMetric {
  valueMinor: number;
  previousMinor: number | null;
  deltaPct: number | null;
}

export interface ClientRankingRow {
  clientId: string;
  name: string;
  color: string;
  receivedMinor: number;
  sharePct: number;
  unpaidMinor: number;
  avgDaysToPay: number | null;
  paymentCount: number;
}

export interface TimeSeriesPoint {
  bucket: string;
  label: string;
  amountMinor: number;
  paymentCount: number;
}

export interface ShareSlice {
  name: string;
  color: string;
  valueMinor: number;
  sharePct: number;
}

export interface OverviewAnalytics {
  displayCurrency: Currency;
  rangeLabel: string;
  previousRangeLabel: string | null;
  kpis: {
    received: KpiMetric;
    billed: KpiMetric;
    outstanding: KpiMetric;
    overdue: KpiMetric;
  };
  incomeByClientTop8: ClientRankingRow[];
  clientRanking: ClientRankingRow[];
  timeSeries: TimeSeriesPoint[];
  shareByClient: ShareSlice[];
  shareByType: ShareSlice[];
  overdueJobs: JobWithDerived[];
  filteredJobs: JobWithDerived[];
  totalReceivedPayments: number;
  jobCountInPeriod: number;
}

export function computeOverviewAnalytics(params: {
  jobs: JobWithDerived[];
  clients: ClientWithStats[];
  filters: OverviewFilters;
  baseCurrency?: Currency;
}): OverviewAnalytics {
  const { jobs, clients, filters, baseCurrency = "USD" } = params;

  const displayCurrency: Currency =
    filters.currency === "all" ? baseCurrency : filters.currency;

  const previousPeriod =
    filters.fromIso && filters.toIso
      ? computePreviousPeriod(filters.fromIso, filters.toIso)
      : null;

  const filteredJobs = jobs.filter((job) => {
    if (filters.clientId !== "all" && job.clientId !== filters.clientId) {
      return false;
    }
    if (filters.jobType !== "all" && job.type !== filters.jobType) {
      return false;
    }
    if (filters.currency !== "all" && job.currency !== filters.currency) {
      return false;
    }
    return true;
  });

  const clientMeta = new Map(clients.map((c) => [c.id, c]));

  let receivedMinor = 0;
  let prevReceivedMinor = previousPeriod ? 0 : null;
  let totalReceivedPayments = 0;

  let billedMinor = 0;
  let prevBilledMinor = previousPeriod ? 0 : null;
  let jobCountInPeriod = 0;

  let outstandingMinor = 0;
  let prevOutstandingMinor = previousPeriod ? 0 : null;

  let overdueMinor = 0;
  let prevOverdueMinor = previousPeriod ? 0 : null;

  const clientAgg = new Map<
    string,
    {
      clientId: string;
      name: string;
      color: string;
      receivedMinor: number;
      unpaidMinor: number;
      payDays: number[];
      paymentCount: number;
    }
  >();

  const getClientAgg = (job: JobWithDerived) => {
    const existing = clientAgg.get(job.clientId);
    if (existing) return existing;
    const meta = clientMeta.get(job.clientId);
    const created = {
      clientId: job.clientId,
      name: meta?.name ?? job.clientName,
      color: meta?.color ?? job.clientColor,
      receivedMinor: 0,
      unpaidMinor: 0,
      payDays: [] as number[],
      paymentCount: 0,
    };
    clientAgg.set(job.clientId, created);
    return created;
  };

  const timeBuckets = new Map<
    string,
    { amountMinor: number; paymentCount: number }
  >();
  const typeAgg = new Map<string, number>();

  for (const job of filteredJobs) {
    const cAgg = getClientAgg(job);

    if (job.workStatus !== "cancelled") {
      // Billed by job_date
      if (isInRange(job.jobDate, filters.fromIso, filters.toIso)) {
        billedMinor += toDisplayMinor(
          job.amountMinor,
          job.currency,
          job.fxRateToVnd,
          displayCurrency,
        );
        jobCountInPeriod += 1;
      } else if (
        previousPeriod &&
        isInRange(job.jobDate, previousPeriod.prevFrom, previousPeriod.prevTo) &&
        prevBilledMinor !== null
      ) {
        prevBilledMinor += toDisplayMinor(
          job.amountMinor,
          job.currency,
          job.fxRateToVnd,
          displayCurrency,
        );
      }

      // Current outstanding & overdue (as of todayIso)
      const currentOutDisplay = toDisplayMinor(
        job.derived.outstandingMinor,
        job.currency,
        job.fxRateToVnd,
        displayCurrency,
      );
      outstandingMinor += currentOutDisplay;
      cAgg.unpaidMinor += currentOutDisplay;
      if (job.derived.isOverdue) {
        overdueMinor += currentOutDisplay;
      }

      // Previous-period snapshot of outstanding & overdue (as of prevTo)
      if (
        previousPeriod &&
        job.jobDate <= previousPeriod.prevTo &&
        prevOutstandingMinor !== null &&
        prevOverdueMinor !== null
      ) {
        const paidByPrevTo = job.payments
          .filter((p) => p.paidAt <= previousPeriod.prevTo)
          .reduce((sum, p) => sum + p.amountMinor, 0);
        const prevState = derivePaymentState({
          amountMinor: job.amountMinor,
          paidMinor: paidByPrevTo,
          workStatus: job.workStatus,
          dueDate: job.dueDate,
          todayIso: previousPeriod.prevTo,
        });
        const prevOutDisplay = toDisplayMinor(
          prevState.outstandingMinor,
          job.currency,
          job.fxRateToVnd,
          displayCurrency,
        );
        prevOutstandingMinor += prevOutDisplay;
        if (prevState.isOverdue) {
          prevOverdueMinor += prevOutDisplay;
        }
      }
    }

    // Payments received by paid_at
    for (const p of job.payments) {
      const displayAmount = toDisplayMinor(
        p.amountMinor,
        job.currency,
        p.fxRateToVnd,
        displayCurrency,
      );

      if (isInRange(p.paidAt, filters.fromIso, filters.toIso)) {
        receivedMinor += displayAmount;
        totalReceivedPayments += 1;

        cAgg.receivedMinor += displayAmount;
        cAgg.paymentCount += 1;
        if (!p.dateEstimated) {
          const days = diffDays(job.jobDate, p.paidAt);
          if (days >= 0) cAgg.payDays.push(days);
        }

        const bucketKey =
          filters.granularity === "month"
            ? p.paidAt.slice(0, 7)
            : filters.granularity === "week"
              ? getIsoWeekStart(p.paidAt)
              : p.paidAt;
        const bucket = timeBuckets.get(bucketKey) ?? {
          amountMinor: 0,
          paymentCount: 0,
        };
        bucket.amountMinor += displayAmount;
        bucket.paymentCount += 1;
        timeBuckets.set(bucketKey, bucket);

        typeAgg.set(job.type, (typeAgg.get(job.type) ?? 0) + displayAmount);
      } else if (
        previousPeriod &&
        isInRange(p.paidAt, previousPeriod.prevFrom, previousPeriod.prevTo) &&
        prevReceivedMinor !== null
      ) {
        prevReceivedMinor += displayAmount;
      }
    }
  }

  const clientRanking: ClientRankingRow[] = Array.from(clientAgg.values())
    .filter((c) => c.receivedMinor > 0 || c.unpaidMinor > 0)
    .map((c) => ({
      clientId: c.clientId,
      name: c.name,
      color: c.color,
      receivedMinor: c.receivedMinor,
      sharePct:
        receivedMinor > 0
          ? Math.round((c.receivedMinor / receivedMinor) * 1000) / 10
          : 0,
      unpaidMinor: c.unpaidMinor,
      avgDaysToPay:
        c.payDays.length > 0
          ? Math.round(
              c.payDays.reduce((sum, d) => sum + d, 0) / c.payDays.length,
            )
          : null,
      paymentCount: c.paymentCount,
    }))
    .sort((a, b) => {
      if (b.receivedMinor !== a.receivedMinor) {
        return b.receivedMinor - a.receivedMinor;
      }
      return b.unpaidMinor - a.unpaidMinor;
    });

  const incomeByClientTop8 = clientRanking
    .filter((c) => c.receivedMinor > 0)
    .slice(0, 8);

  const timeSeries: TimeSeriesPoint[] = Array.from(timeBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, stats]) => ({
      bucket,
      label: formatBucketLabel(bucket, filters.granularity),
      amountMinor: stats.amountMinor,
      paymentCount: stats.paymentCount,
    }));

  // Income share by client (top 7 + Other if > 8)
  const positiveClients = clientRanking.filter((c) => c.receivedMinor > 0);
  const shareByClient: ShareSlice[] = [];
  if (positiveClients.length <= 8) {
    for (const c of positiveClients) {
      shareByClient.push({
        name: c.name,
        color: c.color,
        valueMinor: c.receivedMinor,
        sharePct: c.sharePct,
      });
    }
  } else {
    const top7 = positiveClients.slice(0, 7);
    const restMinor = positiveClients
      .slice(7)
      .reduce((sum, c) => sum + c.receivedMinor, 0);
    for (const c of top7) {
      shareByClient.push({
        name: c.name,
        color: c.color,
        valueMinor: c.receivedMinor,
        sharePct: c.sharePct,
      });
    }
    shareByClient.push({
      name: "Other",
      color: "#DCDCDC",
      valueMinor: restMinor,
      sharePct:
        receivedMinor > 0
          ? Math.round((restMinor / receivedMinor) * 1000) / 10
          : 0,
    });
  }

  // Income share by job type
  const shareByType: ShareSlice[] = Array.from(typeAgg.entries())
    .filter(([, val]) => val > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([typeName, val], idx) => ({
      name: typeName,
      color: CHART_COLORS[idx % CHART_COLORS.length] ?? "#000000",
      valueMinor: val,
      sharePct:
        receivedMinor > 0 ? Math.round((val / receivedMinor) * 1000) / 10 : 0,
    }));

  // Overdue jobs (reusing unpaid summary ordering)
  const unpaidSummary = computeUnpaidSummary(filteredJobs);
  const overdueJobs = unpaidSummary.jobs.filter((j) => j.derived.isOverdue);

  const rangeLabel =
    filters.fromIso && filters.toIso
      ? `${filters.fromIso} → ${filters.toIso}`
      : "All time";
  const previousRangeLabel = previousPeriod
    ? `${previousPeriod.prevFrom} → ${previousPeriod.prevTo}`
    : null;

  return {
    displayCurrency,
    rangeLabel,
    previousRangeLabel,
    kpis: {
      received: {
        valueMinor: receivedMinor,
        previousMinor: prevReceivedMinor,
        deltaPct: computeDeltaPct(receivedMinor, prevReceivedMinor),
      },
      billed: {
        valueMinor: billedMinor,
        previousMinor: prevBilledMinor,
        deltaPct: computeDeltaPct(billedMinor, prevBilledMinor),
      },
      outstanding: {
        valueMinor: outstandingMinor,
        previousMinor: prevOutstandingMinor,
        deltaPct: computeDeltaPct(outstandingMinor, prevOutstandingMinor),
      },
      overdue: {
        valueMinor: overdueMinor,
        previousMinor: prevOverdueMinor,
        deltaPct: computeDeltaPct(overdueMinor, prevOverdueMinor),
      },
    },
    incomeByClientTop8,
    clientRanking,
    timeSeries,
    shareByClient,
    shareByType,
    overdueJobs,
    filteredJobs,
    totalReceivedPayments,
    jobCountInPeriod,
  };
}
