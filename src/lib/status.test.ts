import { describe, expect, it } from "vitest";
import { addDays, diffDays, getMonthBounds, getTodayIsoDate } from "./dates";
import { derivePaymentState } from "./status";

describe("date helpers", () => {
  it("computes today in Asia/Ho_Chi_Minh across UTC midnight boundary", () => {
    // 2027-01-01 18:00 UTC is 2027-01-02 01:00 in Asia/Ho_Chi_Minh (UTC+7)
    expect(getTodayIsoDate(new Date("2027-01-01T18:00:00Z"))).toBe("2027-01-02");
  });

  it("computes day diffs and adds days accurately", () => {
    expect(diffDays("2026-12-01", "2026-12-15")).toBe(14);
    expect(addDays("2026-12-20", 14)).toBe("2027-01-03");
  });

  it("computes month bounds including leap years", () => {
    expect(getMonthBounds("2024-02-10")).toEqual({
      start: "2024-02-01",
      end: "2024-02-29",
    });
    expect(getMonthBounds("2026-12-26")).toEqual({
      start: "2026-12-01",
      end: "2026-12-31",
    });
  });
});

describe("derivePaymentState", () => {
  it("marks unpaid jobs due today as not overdue", () => {
    expect(
      derivePaymentState({
        amountMinor: 10000,
        paidMinor: 0,
        workStatus: "delivered",
        dueDate: "2027-01-01",
        todayIso: "2027-01-01",
      }),
    ).toEqual({
      status: "unpaid",
      outstandingMinor: 10000,
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: "not_due",
    });
  });

  it("classifies aging buckets at exact boundaries", () => {
    expect(
      derivePaymentState({
        amountMinor: 10000,
        paidMinor: 4000,
        workStatus: "delivered",
        dueDate: "2026-12-02",
        todayIso: "2027-01-01",
      }),
    ).toEqual({
      status: "partial",
      outstandingMinor: 6000,
      isOverdue: true,
      daysOverdue: 30,
      agingBucket: "1_30",
    });

    expect(
      derivePaymentState({
        amountMinor: 10000,
        paidMinor: 0,
        workStatus: "delivered",
        dueDate: "2026-12-01",
        todayIso: "2027-01-01",
      }).agingBucket,
    ).toBe("31_60");

    expect(
      derivePaymentState({
        amountMinor: 10000,
        paidMinor: 0,
        workStatus: "delivered",
        dueDate: "2026-11-01",
        todayIso: "2027-01-01",
      }).agingBucket,
    ).toBe("60_plus");
  });

  it("excludes cancelled jobs from outstanding and overdue", () => {
    expect(
      derivePaymentState({
        amountMinor: 10000,
        paidMinor: 0,
        workStatus: "cancelled",
        dueDate: "2026-01-01",
        todayIso: "2027-01-01",
      }),
    ).toEqual({
      status: "unpaid",
      outstandingMinor: 0,
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: null,
    });
  });
});
