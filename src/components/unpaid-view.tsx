"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClockAlert,
  CreditCard,
  Loader2,
  Pencil,
  X,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { JobEditModal } from "@/components/job-edit-modal";
import { getTodayIsoDate } from "@/lib/dates";
import { formatMoney, parseMoneyToMinorUnits } from "@/lib/money";
import type { JobWithDerived } from "@/lib/queries";
import type { AgingBucket } from "@/lib/status";
import { computeUnpaidSummary } from "@/lib/unpaid";
import { cn } from "@/lib/utils";

interface UnpaidViewProps {
  initialJobs: JobWithDerived[];
  dbConfigured: boolean;
  hideHeader?: boolean;
  initialClientId?: string;
  clients?: Array<{ id: string; name: string }>;
  defaultUsdRate?: number;
}

interface PartialModalState {
  job: JobWithDerived;
  amount: string;
  fee: string;
  paidAt: string;
  method: string;
  reference: string;
  note: string;
}

function minorToInputString(minor: number): string {
  const dollars = Math.floor(minor / 100);
  const cents = Math.abs(minor % 100);
  return cents === 0
    ? String(dollars)
    : `${dollars}.${String(cents).padStart(2, "0")}`;
}

export function UnpaidView({
  initialJobs,
  dbConfigured,
  hideHeader = false,
  initialClientId = "all",
  clients,
  defaultUsdRate = 25000,
}: UnpaidViewProps) {
  const router = useRouter();
  const [selectedBucket, setSelectedBucket] = useState<"all" | AgingBucket>(
    "all",
  );
  const [clientFilter, setClientFilter] = useState(initialClientId);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [editingJob, setEditingJob] = useState<JobWithDerived | null>(null);
  const [partialModal, setPartialModal] = useState<PartialModalState | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const editClients = useMemo(() => {
    if (clients && clients.length > 0) return clients;
    const map = new Map<string, string>();
    for (const j of initialJobs) {
      map.set(j.clientId, j.clientName);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, initialJobs]);

  const clientOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const j of initialJobs) {
      if (j.workStatus !== "cancelled" && j.derived.outstandingMinor > 0) {
        map.set(j.clientId, j.clientName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [initialJobs]);

  const preFilteredJobs = useMemo(() => {
    return initialJobs.filter((j) => {
      if (clientFilter !== "all" && j.clientId !== clientFilter) return false;
      return true;
    });
  }, [initialJobs, clientFilter]);

  const summary = useMemo(
    () => computeUnpaidSummary(preFilteredJobs),
    [preFilteredJobs],
  );

  const visibleJobs = useMemo(() => {
    if (selectedBucket === "all") return summary.jobs;
    return summary.jobs.filter(
      (j) => (j.derived.agingBucket ?? "not_due") === selectedBucket,
    );
  }, [summary.jobs, selectedBucket]);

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

  function openPartialModal(job: JobWithDerived) {
    setError(null);
    setPartialModal({
      job,
      amount: minorToInputString(job.derived.outstandingMinor),
      fee: "0",
      paidAt: getTodayIsoDate(),
      method: "PayPal",
      reference: "",
      note: "",
    });
  }

  async function handleSavePartial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!partialModal) return;
    setError(null);

    const amountMinor = parseMoneyToMinorUnits(
      partialModal.amount,
      partialModal.job.currency,
    );
    if (amountMinor === null || amountMinor <= 0) {
      setError("Enter a payment amount greater than zero.");
      return;
    }

    const feeRaw = partialModal.fee.trim();
    const feeMinor =
      feeRaw === ""
        ? 0
        : (parseMoneyToMinorUnits(feeRaw, partialModal.job.currency) ?? null);
    if (feeMinor === null || feeMinor < 0) {
      setError("Enter a valid non-negative fee amount.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: partialModal.job.id,
          amountMinor,
          feeMinor,
          paidAt: partialModal.paidAt,
          fxRateToVnd: partialModal.job.fxRateToVnd,
          method: partialModal.method || null,
          reference: partialModal.reference || null,
          note: partialModal.note || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to record partial payment.");
        return;
      }
      setPartialModal(null);
      router.refresh();
    } catch {
      setError("Network error while recording partial payment.");
    } finally {
      setSaving(false);
    }
  }

  function bucketBadgeClass(job: JobWithDerived): string {
    const bucket = job.derived.agingBucket ?? "not_due";
    if (bucket === "60_plus" || bucket === "31_60") {
      return "bg-negative/10 text-negative";
    }
    if (bucket === "1_30") {
      return "bg-amber-100 text-amber-800";
    }
    return "bg-surface-muted text-muted";
  }

  return (
    <div className={cn("space-y-5", hideHeader ? "" : "p-4 lg:p-6")}>
      {!hideHeader ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
              Unpaid
            </h1>
            <p className="text-[13px] text-muted">
              Outstanding jobs sorted oldest first, grouped by aging bucket.
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[12px] text-muted">Total outstanding</p>
            <p
              className={cn(
                "tabular-nums text-[20px] font-semibold tracking-tight",
                summary.totalOutstandingUsdMinor > 0
                  ? "text-foreground"
                  : "text-positive",
              )}
            >
              {formatMoney(summary.totalOutstandingUsdMinor, "USD")}
            </p>
          </div>
        </div>
      ) : null}

      {!dbConfigured ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <strong>DATABASE_URL</strong> is not configured yet. Connect Neon
          Postgres to view and collect unpaid jobs.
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

      {/* Aging bucket cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summary.buckets.map((bucket) => {
          const isOverdueBucket = bucket.key !== "not_due";
          const amountMinor = bucket.usdMinor;
          const active = selectedBucket === bucket.key;
          return (
            <button
              key={bucket.key}
              type="button"
              onClick={() =>
                setSelectedBucket(active ? "all" : bucket.key)
              }
              className={cn(
                "rounded-2xl border bg-background px-4 py-3.5 text-left transition-colors",
                active
                  ? "border-foreground ring-1 ring-foreground"
                  : "border-border hover:border-foreground/40",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-muted">
                  {bucket.label}
                </span>
                <span className="tabular-nums rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground ring-1 ring-border">
                  {bucket.count}
                </span>
              </div>
              <p
                className={cn(
                  "tabular-nums mt-1.5 text-[20px] font-semibold tracking-tight",
                  isOverdueBucket && amountMinor > 0
                    ? "text-negative"
                    : "text-foreground",
                )}
              >
                {formatMoney(amountMinor, "USD")}
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                {bucket.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedBucket("all")}
          className={cn(
            "h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors",
            selectedBucket === "all"
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-background text-muted hover:text-foreground",
          )}
        >
          All unpaid ({summary.unpaidCount})
        </button>

        {clientOptions.length > 0 ? (
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            aria-label="Filter by client"
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-[13px]"
          >
            <option value="all">All clients</option>
            {clientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <DashboardCard
        icon={<ClockAlert className="h-4 w-4" />}
        title="Outstanding jobs"
        subtitle="Sorted oldest due date first"
        footerLeft={`${visibleJobs.length} job(s) · ${summary.overdueCount} overdue`}
        footerHref="/jobs"
        footerLabel="All jobs"
      >
        {visibleJobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface-muted/60 px-4 py-12 text-center">
            <CheckCircle2 className="h-6 w-6 text-positive" />
            <p className="text-[14px] font-medium text-foreground">
              All caught up — no unpaid jobs
            </p>
            <p className="text-[12px] text-muted">
              {selectedBucket !== "all"
                ? "Try switching back to All unpaid to inspect other buckets."
                : "Every active job is fully paid."}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border text-[12px] text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Client</th>
                    <th className="py-2 pr-3 font-medium">Project</th>
                    <th className="py-2 pr-3 font-medium">Job date</th>
                    <th className="py-2 pr-3 font-medium">Due date</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 text-right font-medium">Total</th>
                    <th className="py-2 pr-3 text-right font-medium">Paid</th>
                    <th className="py-2 pr-3 text-right font-medium">
                      Outstanding
                    </th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {visibleJobs.map((job) => {
                    const isBusy = busyJobId === job.id;
                    return (
                      <tr key={job.id} className="hover:bg-surface-muted/50">
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <Link
                            href={`/clients/${job.clientId}`}
                            className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: job.clientColor }}
                            />
                            {job.clientName}
                          </Link>
                        </td>
                        <td className="max-w-[220px] py-2.5 pr-3">
                          <p className="truncate font-medium text-foreground">
                            {job.title}
                          </p>
                          {job.code ? (
                            <p className="font-mono text-[11px] text-muted">
                              {job.code}
                            </p>
                          ) : null}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 whitespace-nowrap text-[12px] text-muted">
                          {job.jobDate}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 whitespace-nowrap text-[12px] text-muted">
                          {job.dueDate ?? "—"}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 text-[11px] font-medium",
                              bucketBadgeClass(job),
                            )}
                          >
                            {job.derived.isOverdue
                              ? `${job.derived.daysOverdue}d late`
                              : "Not due"}
                          </span>
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                          {formatMoney(job.amountMinor, job.currency)}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                          {formatMoney(job.paidMinor, job.currency)}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right font-semibold text-foreground">
                          {formatMoney(
                            job.derived.outstandingMinor,
                            job.currency,
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingJob(job)}
                              disabled={isBusy}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5 text-muted" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openPartialModal(job)}
                              disabled={isBusy}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-muted" />
                              Partial
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(job)}
                              disabled={isBusy}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-[12px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : null}
                              Mark paid
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="space-y-3 md:hidden">
              {visibleJobs.map((job) => {
                const isBusy = busyJobId === job.id;
                return (
                  <div
                    key={job.id}
                    className="rounded-xl border border-border bg-surface-muted/40 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/clients/${job.clientId}`}
                          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted hover:text-foreground"
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: job.clientColor }}
                          />
                          <span className="truncate">{job.clientName}</span>
                        </Link>
                        <p className="mt-0.5 text-[14px] font-semibold text-foreground">
                          {job.title}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium",
                          bucketBadgeClass(job),
                        )}
                      >
                        {job.derived.isOverdue
                          ? `${job.derived.daysOverdue}d late`
                          : "Not due"}
                      </span>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <div className="text-[12px] text-muted">
                        <p className="tabular-nums">
                          Due {job.dueDate ?? "—"}
                        </p>
                        {job.paidMinor > 0 ? (
                          <p className="tabular-nums">
                            Paid {formatMoney(job.paidMinor, job.currency)} of{" "}
                            {formatMoney(job.amountMinor, job.currency)}
                          </p>
                        ) : null}
                      </div>
                      <p className="tabular-nums text-[18px] font-semibold text-foreground">
                        {formatMoney(
                          job.derived.outstandingMinor,
                          job.currency,
                        )}
                      </p>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingJob(job)}
                        disabled={isBusy}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[13px] font-medium text-foreground disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openPartialModal(job)}
                        disabled={isBusy}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[13px] font-medium text-foreground disabled:opacity-50"
                      >
                        Partial
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(job)}
                        disabled={isBusy}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : null}
                        Mark paid
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </DashboardCard>

      {/* Edit Job modal */}
      {editingJob ? (
        <JobEditModal
          key={editingJob.id}
          job={editingJob}
          clients={editClients}
          defaultUsdRate={defaultUsdRate}
          onClose={() => setEditingJob(null)}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {/* Partial payment modal */}
      {partialModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form
            onSubmit={handleSavePartial}
            className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold">
                  Add partial payment
                </h2>
                <p className="truncate text-[12px] text-muted">
                  {partialModal.job.title} · Remaining{" "}
                  <span className="tabular-nums font-medium text-foreground">
                    {formatMoney(
                      partialModal.job.derived.outstandingMinor,
                      partialModal.job.currency,
                    )}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPartialModal(null)}
                className="rounded-md p-1 text-muted hover:text-foreground"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">
                    Amount ({partialModal.job.currency})
                  </label>
                  <input
                    required
                    value={partialModal.amount}
                    onChange={(e) =>
                      setPartialModal({
                        ...partialModal,
                        amount: e.target.value,
                      })
                    }
                    className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">
                    Fee (optional)
                  </label>
                  <input
                    value={partialModal.fee}
                    onChange={(e) =>
                      setPartialModal({ ...partialModal, fee: e.target.value })
                    }
                    className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">Paid date</label>
                  <input
                    type="date"
                    required
                    value={partialModal.paidAt}
                    onChange={(e) =>
                      setPartialModal({
                        ...partialModal,
                        paidAt: e.target.value,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">Method</label>
                  <input
                    value={partialModal.method}
                    onChange={(e) =>
                      setPartialModal({
                        ...partialModal,
                        method: e.target.value,
                      })
                    }
                    placeholder="PayPal, Bank…"
                    className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">
                  Reference / Transaction ID
                </label>
                <input
                  value={partialModal.reference}
                  onChange={(e) =>
                    setPartialModal({
                      ...partialModal,
                      reference: e.target.value,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Note</label>
                <input
                  value={partialModal.note}
                  onChange={(e) =>
                    setPartialModal({ ...partialModal, note: e.target.value })
                  }
                  placeholder="Optional note"
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPartialModal(null)}
                className="h-9 rounded-lg border border-border px-3 text-[13px] font-medium hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Save payment
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
