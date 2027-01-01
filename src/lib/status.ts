import type { WorkStatus } from "@/db/schema";
import { diffDays, getTodayIsoDate } from "./dates";

export type PaymentStatus = "unpaid" | "partial" | "paid";
export type AgingBucket = "not_due" | "1_30" | "31_60" | "60_plus";

export interface DerivedPaymentState {
  status: PaymentStatus;
  outstandingMinor: number;
  isOverdue: boolean;
  daysOverdue: number;
  agingBucket: AgingBucket | null;
}

/**
 * Derives payment status, outstanding balance, overdue flag, and aging bucket.
 * Payment status is NEVER stored in the database per PLAN.md Section 3.
 */
export function derivePaymentState(params: {
  amountMinor: number;
  paidMinor: number;
  workStatus: WorkStatus;
  dueDate: string | null;
  todayIso?: string;
}): DerivedPaymentState {
  const {
    amountMinor,
    paidMinor,
    workStatus,
    dueDate,
    todayIso = getTodayIsoDate(),
  } = params;

  const status: PaymentStatus =
    paidMinor <= 0 ? "unpaid" : paidMinor >= amountMinor ? "paid" : "partial";

  if (workStatus === "cancelled") {
    return {
      status,
      outstandingMinor: 0,
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: null,
    };
  }

  const outstandingMinor = Math.max(0, amountMinor - paidMinor);
  if (outstandingMinor === 0) {
    return {
      status: "paid",
      outstandingMinor: 0,
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: null,
    };
  }

  if (!dueDate) {
    return {
      status,
      outstandingMinor,
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: "not_due",
    };
  }

  const daysLate = diffDays(dueDate, todayIso);
  if (daysLate <= 0) {
    return {
      status,
      outstandingMinor,
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: "not_due",
    };
  }

  const agingBucket: AgingBucket =
    daysLate <= 30 ? "1_30" : daysLate <= 60 ? "31_60" : "60_plus";

  return {
    status,
    outstandingMinor,
    isOverdue: true,
    daysOverdue: daysLate,
    agingBucket,
  };
}
