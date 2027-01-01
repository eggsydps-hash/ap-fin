"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { JobEditModal } from "@/components/job-edit-modal";
import { formatMoney } from "@/lib/money";
import type { JobWithDerived } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface ClientJobsTableProps {
  jobs: JobWithDerived[];
  clients: Array<{ id: string; name: string }>;
  defaultUsdRate?: number;
}

export function ClientJobsTable({
  jobs,
  clients,
  defaultUsdRate = 25000,
}: ClientJobsTableProps) {
  const router = useRouter();
  const [editingJob, setEditingJob] = useState<JobWithDerived | null>(null);

  if (jobs.length === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
        No jobs recorded for this client yet.
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-border text-[12px] text-muted">
            <tr>
              <th className="py-2 pr-3 font-medium">Date</th>
              <th className="py-2 pr-3 font-medium">Project</th>
              <th className="py-2 pr-3 font-medium">Type</th>
              <th className="py-2 pr-3 text-right font-medium">Amount</th>
              <th className="py-2 pr-3 text-right font-medium">Paid</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {jobs.map((job) => (
              <tr key={job.id} className="hover:bg-surface-muted/50">
                <td className="tabular-nums py-2.5 pr-3 whitespace-nowrap text-[12px] text-muted">
                  {job.jobDate}
                </td>
                <td className="max-w-[240px] py-2.5 pr-3">
                  <button
                    type="button"
                    onClick={() => setEditingJob(job)}
                    className="block max-w-full truncate text-left font-medium text-foreground hover:underline"
                  >
                    {job.title}
                  </button>
                  {job.code ? (
                    <p className="font-mono text-[11px] text-muted">
                      {job.code}
                    </p>
                  ) : null}
                </td>
                <td className="py-2.5 pr-3 text-[12px] text-muted">
                  {job.type}
                </td>
                <td className="tabular-nums py-2.5 pr-3 text-right font-medium">
                  {formatMoney(job.amountMinor, job.currency)}
                </td>
                <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                  {formatMoney(job.paidMinor, job.currency)}
                </td>
                <td className="py-2.5 pr-3 whitespace-nowrap">
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[11px] font-medium",
                      job.workStatus === "cancelled"
                        ? "bg-surface-muted text-muted line-through"
                        : job.derived.status === "paid"
                          ? "bg-positive/10 text-positive"
                          : job.derived.isOverdue
                            ? "bg-negative/10 text-negative"
                            : job.derived.status === "partial"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-surface-muted text-muted",
                    )}
                  >
                    {job.workStatus === "cancelled"
                      ? "Cancelled"
                      : job.derived.isOverdue
                        ? `${job.derived.daysOverdue}d late`
                        : job.derived.status}
                  </span>
                </td>
                <td className="py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditingJob(job)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted"
                  >
                    <Pencil className="h-3.5 w-3.5 text-muted" />
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingJob ? (
        <JobEditModal
          key={editingJob.id}
          job={editingJob}
          clients={clients}
          defaultUsdRate={defaultUsdRate}
          onClose={() => setEditingJob(null)}
          onSaved={() => router.refresh()}
        />
      ) : null}
    </>
  );
}
