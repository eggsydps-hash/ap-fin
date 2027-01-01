import { describe, expect, it } from "vitest";
import type { Currency, JobType, WorkStatus } from "@/db/schema";
import {
  computeOverviewAnalytics,
  computePreviousPeriod,
  parseOverviewFilters,
} from "./analytics";
import type { ClientWithStats, JobWithDerived } from "./queries";
import { derivePaymentState } from "./status";

function makeClient(id: string, name: string, color: string): ClientWithStats {
  return {
    id,
    name,
    color,
    contact: null,
    socialUrl: null,
    source: null,
    notes: null,
    jobCount: 0,
    billedVndMinor: 0,
    receivedVndMinor: 0,
    unpaidVndMinor: 0,
    billedUsdMinor: 0,
    receivedUsdMinor: 0,
    unpaidUsdMinor: 0,
    avgDaysToPay: null,
  };
}

function makeJob(params: {
  id: string;
  clientId: string;
  clientName: string;
  clientColor: string;
  type?: JobType;
  amountMinor: number;
  currency?: Currency;
  fxRateToVnd?: number;
  jobDate: string;
  dueDate: string | null;
  workStatus?: WorkStatus;
  payments?: Array<{
    amountMinor: number;
    paidAt: string;
    fxRateToVnd?: number;
    dateEstimated?: boolean;
  }>;
  todayIso: string;
}): JobWithDerived {
  const currency = params.currency ?? "USD";
  const fxRateToVnd = params.fxRateToVnd ?? (currency === "VND" ? 1 : 25000);
  const workStatus = params.workStatus ?? "delivered";
  const paymentRows = (params.payments ?? []).map((p, idx) => ({
    id: `${params.id}-p-${idx}`,
    amountMinor: p.amountMinor,
    feeMinor: 0,
    paidAt: p.paidAt,
    fxRateToVnd: p.fxRateToVnd ?? fxRateToVnd,
    method: "PayPal",
    reference: null,
    note: null,
    dateEstimated: p.dateEstimated ?? false,
  }));
  const paidMinor = paymentRows.reduce((sum, p) => sum + p.amountMinor, 0);

  return {
    id: params.id,
    code: null,
    clientId: params.clientId,
    clientName: params.clientName,
    clientColor: params.clientColor,
    title: params.id,
    type: params.type ?? "Custom",
    amountMinor: params.amountMinor,
    currency,
    fxRateToVnd,
    jobDate: params.jobDate,
    deliveredDate: null,
    dueDate: params.dueDate,
    workStatus,
    brief: null,
    inputUrl: null,
    outputUrl: null,
    revisions: 0,
    notes: null,
    paidMinor,
    feeMinor: 0,
    payments: paymentRows,
    derived: derivePaymentState({
      amountMinor: params.amountMinor,
      paidMinor,
      workStatus,
      dueDate: params.dueDate,
      todayIso: params.todayIso,
    }),
  };
}

describe("parseOverviewFilters", () => {
  const todayIso = "2027-01-15";

  it("uses safe defaults and ignores invalid params", () => {
    const filters = parseOverviewFilters(
      {
        tab: "bogus",
        range: "invalid",
        granularity: "year",
        currency: "EUR",
      },
      todayIso,
    );
    expect(filters).toEqual({
      tab: "income",
      range: "12m",
      fromIso: "2026-01-16",
      toIso: "2027-01-15",
      granularity: "month",
      clientId: "all",
      jobType: "all",
      currency: "all",
    });
  });

  it("resolves this_month and custom ranges", () => {
    expect(
      parseOverviewFilters({ range: "this_month" }, todayIso),
    ).toMatchObject({
      fromIso: "2027-01-01",
      toIso: "2027-01-15",
    });

    expect(
      parseOverviewFilters(
        { range: "custom", from: "2026-10-01", to: "2026-10-31" },
        todayIso,
      ),
    ).toMatchObject({
      fromIso: "2026-10-01",
      toIso: "2026-10-31",
    });
  });
});

describe("computePreviousPeriod", () => {
  it("computes the exact preceding span of equal inclusive length", () => {
    expect(computePreviousPeriod("2027-01-01", "2027-01-07")).toEqual({
      prevFrom: "2026-12-25",
      prevTo: "2026-12-31",
    });
    expect(computePreviousPeriod("2026-12-01", "2026-12-31")).toEqual({
      prevFrom: "2026-10-31",
      prevTo: "2026-11-30",
    });
  });
});

describe("computeOverviewAnalytics", () => {
  const todayIso = "2027-01-15";
  const clients = [
    makeClient("c1", "Alpha", "#000000"),
    makeClient("c2", "Beta", "#4490E2"),
  ];

  const jobs: JobWithDerived[] = [
    // Current period paid USD job (old FX rate on payment)
    makeJob({
      id: "j1",
      clientId: "c1",
      clientName: "Alpha",
      clientColor: "#000000",
      type: "Standard",
      amountMinor: 10000, // $100
      currency: "USD",
      fxRateToVnd: 25000,
      jobDate: "2027-01-02",
      dueDate: "2027-01-16",
      payments: [{ amountMinor: 10000, paidAt: "2027-01-06", fxRateToVnd: 24000 }],
      todayIso,
    }),
    // Previous period paid USD job
    makeJob({
      id: "j2",
      clientId: "c1",
      clientName: "Alpha",
      clientColor: "#000000",
      type: "Basic",
      amountMinor: 5000, // $50
      currency: "USD",
      fxRateToVnd: 25000,
      jobDate: "2026-12-20",
      dueDate: "2027-01-03",
      payments: [{ amountMinor: 5000, paidAt: "2026-12-22", fxRateToVnd: 25000 }],
      todayIso,
    }),
    // Overdue partial VND job (billed in Dec, half paid in Jan)
    makeJob({
      id: "j3",
      clientId: "c2",
      clientName: "Beta",
      clientColor: "#4490E2",
      type: "Custom",
      amountMinor: 2_000_000,
      currency: "VND",
      fxRateToVnd: 1,
      jobDate: "2026-12-10",
      dueDate: "2026-12-24",
      payments: [{ amountMinor: 500_000, paidAt: "2027-01-10", fxRateToVnd: 1 }],
      todayIso,
    }),
    // Cancelled job must be excluded from billed, outstanding, overdue
    makeJob({
      id: "j4",
      clientId: "c2",
      clientName: "Beta",
      clientColor: "#4490E2",
      type: "Event",
      amountMinor: 9999,
      currency: "USD",
      jobDate: "2027-01-05",
      dueDate: "2027-01-01",
      workStatus: "cancelled",
      todayIso,
    }),
  ];

  it("computes VND totals using saved record FX rates and previous-period deltas", () => {
    const filters = parseOverviewFilters(
      { range: "custom", from: "2027-01-01", to: "2027-01-15", granularity: "day" },
      todayIso,
    );
    const analytics = computeOverviewAnalytics({
      jobs,
      clients,
      filters,
      baseCurrency: "VND",
    });

    expect(analytics.displayCurrency).toBe("VND");
    // Received in Jan 1..15: j1 payment (100 * 24000 = 2,400,000) + j3 partial (500,000)
    expect(analytics.kpis.received.valueMinor).toBe(2_900_000);
    // Prev period Dec 17..31: j2 payment (50 * 25000 = 1,250,000)
    expect(analytics.kpis.received.previousMinor).toBe(1_250_000);
    expect(analytics.kpis.received.deltaPct).toBe(132);

    // Billed in Jan 1..15: j1 only (j4 is cancelled) = 2,500,000
    expect(analytics.kpis.billed.valueMinor).toBe(2_500_000);
    // Prev period Dec 17..31: j2 = 1,250,000
    expect(analytics.kpis.billed.previousMinor).toBe(1_250_000);
    expect(analytics.kpis.billed.deltaPct).toBe(100);

    // Current outstanding: j3 remaining = 1,500,000
    expect(analytics.kpis.outstanding.valueMinor).toBe(1_500_000);
    // Current overdue: j3 due 2026-12-24 < 2027-01-15
    expect(analytics.kpis.overdue.valueMinor).toBe(1_500_000);
    expect(analytics.overdueJobs).toHaveLength(1);
    expect(analytics.overdueJobs[0]?.id).toBe("j3");

    // Client ranking sorted by receivedMinor desc
    expect(analytics.clientRanking[0]?.name).toBe("Alpha");
    expect(analytics.clientRanking[0]?.avgDaysToPay).toBe(4);
    expect(analytics.clientRanking[1]?.name).toBe("Beta");
    expect(analytics.clientRanking[1]?.unpaidMinor).toBe(1_500_000);

    // Time series buckets (day granularity)
    expect(analytics.timeSeries).toHaveLength(2);
    expect(analytics.timeSeries[0]?.bucket).toBe("2027-01-06");
    expect(analytics.timeSeries[1]?.bucket).toBe("2027-01-10");
  });

  it("defaults displayCurrency to USD when baseCurrency is omitted", () => {
    const filters = parseOverviewFilters(
      { range: "custom", from: "2027-01-01", to: "2027-01-15" },
      todayIso,
    );
    const analytics = computeOverviewAnalytics({ jobs, clients, filters });

    expect(analytics.displayCurrency).toBe("USD");
    expect(analytics.kpis.received.valueMinor).toBe(10000);
    expect(analytics.kpis.billed.valueMinor).toBe(10000);
    expect(analytics.kpis.outstanding.valueMinor).toBe(0);
    expect(analytics.kpis.overdue.valueMinor).toBe(0);
  });

  it("filters to USD only when currency=USD", () => {
    const filters = parseOverviewFilters(
      { range: "custom", from: "2027-01-01", to: "2027-01-15", currency: "USD" },
      todayIso,
    );
    const analytics = computeOverviewAnalytics({ jobs, clients, filters });

    expect(analytics.displayCurrency).toBe("USD");
    expect(analytics.kpis.received.valueMinor).toBe(10000);
    expect(analytics.kpis.billed.valueMinor).toBe(10000);
    expect(analytics.kpis.outstanding.valueMinor).toBe(0);
    expect(analytics.kpis.overdue.valueMinor).toBe(0);
  });

  it("groups payments into ISO week buckets when granularity=week", () => {
    const filters = parseOverviewFilters(
      { range: "all", granularity: "week" },
      todayIso,
    );
    const analytics = computeOverviewAnalytics({ jobs, clients, filters });
    expect(analytics.kpis.received.deltaPct).toBeNull();
    // 2026-12-22 (Tue -> Mon 2026-12-21), 2027-01-06 (Wed -> Mon 2027-01-04), 2027-01-10 (Sun -> Mon 2027-01-04)
    expect(analytics.timeSeries.map((p) => p.bucket)).toEqual([
      "2026-12-21",
      "2027-01-04",
    ]);
  });
});
