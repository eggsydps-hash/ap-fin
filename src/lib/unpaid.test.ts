import { describe, expect, it } from "vitest";
import type { Currency, WorkStatus } from "@/db/schema";
import { getTodayIsoDate } from "./dates";
import type { JobWithDerived } from "./queries";
import { derivePaymentState } from "./status";
import { computeUnpaidSummary } from "./unpaid";

function makeJob(params: {
  id: string;
  title: string;
  amountMinor: number;
  paidMinor?: number;
  currency?: Currency;
  fxRateToVnd?: number;
  jobDate: string;
  dueDate: string | null;
  workStatus?: WorkStatus;
  todayIso: string;
}): JobWithDerived {
  const paidMinor = params.paidMinor ?? 0;
  const workStatus = params.workStatus ?? "delivered";
  const currency = params.currency ?? "USD";
  const fxRateToVnd = params.fxRateToVnd ?? (currency === "VND" ? 1 : 25000);
  const derived = derivePaymentState({
    amountMinor: params.amountMinor,
    paidMinor,
    workStatus,
    dueDate: params.dueDate,
    todayIso: params.todayIso,
  });

  return {
    id: params.id,
    code: null,
    clientId: "client-1",
    clientName: "Acme",
    clientColor: "#000000",
    title: params.title,
    type: "Custom",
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
    payments: [],
    derived,
  };
}

describe("computeUnpaidSummary", () => {
  const todayIso = "2027-01-01";

  it("uses Asia/Ho_Chi_Minh date boundary for today", () => {
    // 2027-01-01 16:59 UTC is 2027-01-01 23:59 ICT
    expect(getTodayIsoDate(new Date("2027-01-01T16:59:59Z"))).toBe("2027-01-01");
    // 2027-01-01 17:00 UTC is 2027-01-02 00:00 ICT
    expect(getTodayIsoDate(new Date("2027-01-01T17:00:00Z"))).toBe("2027-01-02");
  });

  it("classifies aging buckets at exact boundaries and excludes paid/cancelled jobs", () => {
    const jobs: JobWithDerived[] = [
      makeJob({
        id: "due-tomorrow",
        title: "Due tomorrow",
        amountMinor: 1000,
        jobDate: "2026-12-20",
        dueDate: "2027-01-02",
        todayIso,
      }),
      makeJob({
        id: "due-today",
        title: "Due today",
        amountMinor: 2000,
        jobDate: "2026-12-18",
        dueDate: "2027-01-01",
        todayIso,
      }),
      makeJob({
        id: "missing-due",
        title: "No due date",
        amountMinor: 3000,
        jobDate: "2026-12-15",
        dueDate: null,
        todayIso,
      }),
      makeJob({
        id: "late-1",
        title: "1 day late",
        amountMinor: 4000,
        jobDate: "2026-12-17",
        dueDate: "2026-12-31",
        todayIso,
      }),
      makeJob({
        id: "late-30",
        title: "30 days late",
        amountMinor: 5000,
        paidMinor: 2000, // 3000 remaining
        jobDate: "2026-11-20",
        dueDate: "2026-12-02",
        todayIso,
      }),
      makeJob({
        id: "late-31",
        title: "31 days late",
        amountMinor: 6000,
        jobDate: "2026-11-15",
        dueDate: "2026-12-01",
        todayIso,
      }),
      makeJob({
        id: "late-60",
        title: "60 days late",
        amountMinor: 7000,
        jobDate: "2026-10-15",
        dueDate: "2026-11-02",
        todayIso,
      }),
      makeJob({
        id: "late-61",
        title: "61 days late",
        amountMinor: 8000,
        jobDate: "2026-10-10",
        dueDate: "2026-11-01",
        todayIso,
      }),
      makeJob({
        id: "paid-job",
        title: "Already paid",
        amountMinor: 9000,
        paidMinor: 9000,
        jobDate: "2026-10-01",
        dueDate: "2026-10-15",
        todayIso,
      }),
      makeJob({
        id: "cancelled-job",
        title: "Cancelled",
        amountMinor: 9999,
        paidMinor: 0,
        jobDate: "2026-09-01",
        dueDate: "2026-09-15",
        workStatus: "cancelled",
        todayIso,
      }),
    ];

    const summary = computeUnpaidSummary(jobs);

    expect(summary.unpaidCount).toBe(8);
    expect(summary.overdueCount).toBe(5);
    // Oldest first: 61d, 60d, 31d, 30d, missing-due (2026-12-15), 1d (2026-12-31), due-today, due-tomorrow
    expect(summary.jobs[0]?.id).toBe("late-61");
    expect(summary.jobs[1]?.id).toBe("late-60");
    expect(summary.jobs[2]?.id).toBe("late-31");
    expect(summary.jobs[3]?.id).toBe("late-30");
    expect(summary.jobs[summary.jobs.length - 1]?.id).toBe("due-tomorrow");

    const byKey = new Map(summary.buckets.map((b) => [b.key, b]));
    expect(byKey.get("not_due")?.count).toBe(3);
    expect(byKey.get("not_due")?.usdMinor).toBe(1000 + 2000 + 3000);
    expect(byKey.get("1_30")?.count).toBe(2);
    expect(byKey.get("1_30")?.usdMinor).toBe(4000 + 3000);
    expect(byKey.get("31_60")?.count).toBe(2);
    expect(byKey.get("31_60")?.usdMinor).toBe(6000 + 7000);
    expect(byKey.get("60_plus")?.count).toBe(1);
    expect(byKey.get("60_plus")?.usdMinor).toBe(8000);

    expect(summary.totalOutstandingUsdMinor).toBe(
      1000 + 2000 + 3000 + 4000 + 3000 + 6000 + 7000 + 8000,
    );
    expect(summary.totalOverdueUsdMinor).toBe(4000 + 3000 + 6000 + 7000 + 8000);
  });

  it("converts mixed USD and VND jobs using each job's saved fxRateToVnd", () => {
    const jobs: JobWithDerived[] = [
      makeJob({
        id: "usd-old",
        title: "Old FX USD job",
        amountMinor: 10000, // $100
        currency: "USD",
        fxRateToVnd: 24000,
        jobDate: "2026-11-01",
        dueDate: "2026-11-15",
        todayIso,
      }),
      makeJob({
        id: "vnd-job",
        title: "VND job",
        amountMinor: 1_500_000,
        currency: "VND",
        fxRateToVnd: 1,
        jobDate: "2026-12-20",
        dueDate: "2027-01-10",
        todayIso,
      }),
    ];

    const summary = computeUnpaidSummary(jobs);
    expect(summary.totalOutstandingVndMinor).toBe(2_400_000 + 1_500_000);
    expect(summary.totalOverdueVndMinor).toBe(2_400_000);
    expect(summary.totalOutstandingUsdMinor).toBe(10000);
  });
});
