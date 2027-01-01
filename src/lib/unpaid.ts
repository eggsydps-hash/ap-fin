import type { AgingBucket } from "./status";
import { toVndMinorUnits } from "./money";
import type { JobWithDerived } from "./queries";

export interface AgingBucketMeta {
  key: AgingBucket;
  label: string;
  shortLabel: string;
  description: string;
  tone: "neutral" | "warn" | "danger" | "critical";
}

export const AGING_BUCKET_META: readonly AgingBucketMeta[] = [
  {
    key: "not_due",
    label: "Not due yet",
    shortLabel: "Not due",
    description: "Due today or later",
    tone: "neutral",
  },
  {
    key: "1_30",
    label: "1–30 days late",
    shortLabel: "1–30d",
    description: "Recently overdue",
    tone: "warn",
  },
  {
    key: "31_60",
    label: "31–60 days late",
    shortLabel: "31–60d",
    description: "Follow up recommended",
    tone: "danger",
  },
  {
    key: "60_plus",
    label: "60+ days late",
    shortLabel: "60+d",
    description: "Urgent follow-up",
    tone: "critical",
  },
] as const;

export interface AgingBucketSummary {
  key: AgingBucket;
  label: string;
  shortLabel: string;
  description: string;
  tone: AgingBucketMeta["tone"];
  count: number;
  vndMinor: number;
  usdMinor: number;
}

export interface UnpaidSummary {
  jobs: JobWithDerived[];
  buckets: AgingBucketSummary[];
  totalOutstandingVndMinor: number;
  totalOverdueVndMinor: number;
  totalOutstandingUsdMinor: number;
  totalOverdueUsdMinor: number;
  unpaidCount: number;
  overdueCount: number;
}

/**
 * Filters to active unpaid/partially-paid jobs, sorts oldest due date first,
 * and computes integer minor-unit totals across aging buckets.
 */
export function computeUnpaidSummary(jobs: JobWithDerived[]): UnpaidSummary {
  const unpaidJobs = jobs
    .filter(
      (job) => job.workStatus !== "cancelled" && job.derived.outstandingMinor > 0,
    )
    .slice()
    .sort((a, b) => {
      const aDate = a.dueDate ?? a.jobDate;
      const bDate = b.dueDate ?? b.jobDate;
      const byDue = aDate.localeCompare(bDate);
      if (byDue !== 0) return byDue;
      const byJobDate = a.jobDate.localeCompare(b.jobDate);
      if (byJobDate !== 0) return byJobDate;
      return a.title.localeCompare(b.title);
    });

  const bucketMap = new Map<AgingBucket, AgingBucketSummary>(
    AGING_BUCKET_META.map((meta) => [
      meta.key,
      {
        ...meta,
        count: 0,
        vndMinor: 0,
        usdMinor: 0,
      },
    ]),
  );

  let totalOutstandingVndMinor = 0;
  let totalOverdueVndMinor = 0;
  let totalOutstandingUsdMinor = 0;
  let totalOverdueUsdMinor = 0;
  let overdueCount = 0;

  for (const job of unpaidJobs) {
    const outMinor = job.derived.outstandingMinor;
    const outVndMinor = toVndMinorUnits(
      outMinor,
      job.currency,
      job.fxRateToVnd,
    );

    totalOutstandingVndMinor += outVndMinor;
    if (job.currency === "USD") {
      totalOutstandingUsdMinor += outMinor;
    }

    if (job.derived.isOverdue) {
      overdueCount += 1;
      totalOverdueVndMinor += outVndMinor;
      if (job.currency === "USD") {
        totalOverdueUsdMinor += outMinor;
      }
    }

    const bucketKey: AgingBucket = job.derived.agingBucket ?? "not_due";
    const bucket = bucketMap.get(bucketKey);
    if (bucket) {
      bucket.count += 1;
      bucket.vndMinor += outVndMinor;
      if (job.currency === "USD") {
        bucket.usdMinor += outMinor;
      }
    }
  }

  return {
    jobs: unpaidJobs,
    buckets: AGING_BUCKET_META.map((meta) => bucketMap.get(meta.key)!),
    totalOutstandingVndMinor,
    totalOverdueVndMinor,
    totalOutstandingUsdMinor,
    totalOverdueUsdMinor,
    unpaidCount: unpaidJobs.length,
    overdueCount,
  };
}
