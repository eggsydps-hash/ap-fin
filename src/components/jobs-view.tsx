"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import {
  CURRENCIES,
  JOB_TYPES,
  WORK_STATUSES,
  type Currency,
  type JobType,
  type WorkStatus,
} from "@/db/schema";
import { getTodayIsoDate } from "@/lib/dates";
import { formatMoney, parseMoneyToMinorUnits } from "@/lib/money";
import type { ClientWithStats, JobWithDerived } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface JobsViewProps {
  initialJobs: JobWithDerived[];
  clients: ClientWithStats[];
  defaultUsdRate: number;
  dbConfigured: boolean;
  autoOpenAdd?: boolean;
}

interface JobFormState {
  id?: string;
  clientId: string;
  code: string;
  title: string;
  type: JobType;
  amount: string;
  currency: Currency;
  fxRateToVnd: string;
  jobDate: string;
  dueDate: string;
  workStatus: WorkStatus;
  notes: string;
}

interface PaymentFormState {
  job: JobWithDerived;
  amount: string;
  fee: string;
  paidAt: string;
  method: string;
  reference: string;
  note: string;
}

function minorToInputString(minor: number, currency: Currency): string {
  if (currency === "VND") return String(minor);
  const dollars = Math.floor(minor / 100);
  const cents = Math.abs(minor % 100);
  return cents === 0 ? String(dollars) : `${dollars}.${String(cents).padStart(2, "0")}`;
}

export function JobsView({
  initialJobs,
  clients,
  defaultUsdRate,
  dbConfigured,
  autoOpenAdd = false,
}: JobsViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currencyFilter, setCurrencyFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "amount_desc" | "due_asc">(
    "date_desc",
  );
  const [jobModal, setJobModal] = useState<JobFormState | null>(() => {
    if (!autoOpenAdd || !dbConfigured || clients.length === 0) return null;
    return {
      clientId: clients[0]?.id ?? "",
      code: "",
      title: "",
      type: "Custom",
      amount: "",
      currency: "USD",
      fxRateToVnd: String(defaultUsdRate),
      jobDate: getTodayIsoDate(),
      dueDate: "",
      workStatus: "in_progress",
      notes: "",
    };
  });
  const [paymentModal, setPaymentModal] = useState<PaymentFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = initialJobs.filter((job) => {
      if (clientFilter !== "all" && job.clientId !== clientFilter) return false;
      if (currencyFilter !== "all" && job.currency !== currencyFilter) return false;
      if (statusFilter === "overdue" && !job.derived.isOverdue) return false;
      if (
        (statusFilter === "unpaid" ||
          statusFilter === "partial" ||
          statusFilter === "paid") &&
        job.derived.status !== statusFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${job.title} ${job.clientName} ${job.code ?? ""} ${job.type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "date_asc") return a.jobDate.localeCompare(b.jobDate);
      if (sortBy === "amount_desc") return b.amountMinor - a.amountMinor;
      if (sortBy === "due_asc") {
        return (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31");
      }
      return b.jobDate.localeCompare(a.jobDate);
    });
    return list;
  }, [initialJobs, search, clientFilter, statusFilter, currencyFilter, sortBy]);

  function openAddJob() {
    setError(null);
    setJobModal({
      clientId: clients[0]?.id ?? "",
      code: "",
      title: "",
      type: "Custom",
      amount: "",
      currency: "USD",
      fxRateToVnd: String(defaultUsdRate),
      jobDate: getTodayIsoDate(),
      dueDate: "",
      workStatus: "in_progress",
      notes: "",
    });
  }

  function openEditJob(job: JobWithDerived) {
    setError(null);
    setJobModal({
      id: job.id,
      clientId: job.clientId,
      code: job.code ?? "",
      title: job.title,
      type: job.type,
      amount: minorToInputString(job.amountMinor, job.currency),
      currency: job.currency,
      fxRateToVnd: String(job.fxRateToVnd),
      jobDate: job.jobDate,
      dueDate: job.dueDate ?? "",
      workStatus: job.workStatus,
      notes: job.notes ?? "",
    });
  }

  function openPaymentModal(job: JobWithDerived) {
    setError(null);
    const remaining = job.derived.outstandingMinor;
    setPaymentModal({
      job,
      amount: remaining > 0 ? minorToInputString(remaining, job.currency) : "",
      fee: "0",
      paidAt: getTodayIsoDate(),
      method: "PayPal",
      reference: "",
      note: "",
    });
  }

  async function handleSaveJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!jobModal) return;
    setError(null);

    const amountMinor = parseMoneyToMinorUnits(jobModal.amount, jobModal.currency);
    if (amountMinor === null || amountMinor < 0) {
      setError("Enter a valid non-negative amount.");
      return;
    }

    const fxRateToVnd =
      jobModal.currency === "VND"
        ? 1
        : Math.max(1, Math.round(Number(jobModal.fxRateToVnd) || defaultUsdRate));

    setSaving(true);
    try {
      const payload = {
        clientId: jobModal.clientId,
        code: jobModal.code || null,
        title: jobModal.title,
        type: jobModal.type,
        amountMinor,
        currency: jobModal.currency,
        fxRateToVnd,
        jobDate: jobModal.jobDate,
        dueDate: jobModal.dueDate || null,
        workStatus: jobModal.workStatus,
        notes: jobModal.notes || null,
      };

      const res = await fetch(
        jobModal.id ? `/api/jobs/${jobModal.id}` : "/api/jobs",
        {
          method: jobModal.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save job.");
        return;
      }
      setJobModal(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteJob(job: JobWithDerived) {
    if (!window.confirm(`Delete job "${job.title}" and its payments?`)) return;
    setError(null);
    const res = await fetch(`/api/jobs/${job.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Failed to delete job.");
      return;
    }
    router.refresh();
  }

  async function handleSavePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentModal) return;
    setError(null);

    const amountMinor = parseMoneyToMinorUnits(
      paymentModal.amount,
      paymentModal.job.currency,
    );
    if (amountMinor === null || amountMinor <= 0) {
      setError("Enter a payment amount greater than zero.");
      return;
    }
    const feeMinor =
      paymentModal.fee.trim() === ""
        ? 0
        : (parseMoneyToMinorUnits(paymentModal.fee, paymentModal.job.currency) ?? 0);

    setSaving(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: paymentModal.job.id,
          amountMinor,
          feeMinor,
          paidAt: paymentModal.paidAt,
          method: paymentModal.method || null,
          reference: paymentModal.reference || null,
          note: paymentModal.note || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to record payment.");
        return;
      }
      setPaymentModal(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePayment(paymentId: string) {
    if (!window.confirm("Remove this payment record?")) return;
    const res = await fetch(`/api/payments/${paymentId}`, { method: "DELETE" });
    if (!res.ok) {
      setError("Failed to delete payment.");
      return;
    }
    setPaymentModal(null);
    router.refresh();
  }

  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
            Jobs
          </h1>
          <p className="text-[13px] text-muted">
            Search, filter, add, edit jobs, and record full or partial payments.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddJob}
          disabled={!dbConfigured || clients.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add job
        </button>
      </div>

      {!dbConfigured ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <strong>DATABASE_URL</strong> is not configured yet. Connect Neon
          Postgres to add and manage jobs.
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-muted px-4 py-3 text-[13px] text-muted">
          No clients yet.{" "}
          <Link href="/clients" className="font-medium text-foreground underline">
            Add a client
          </Link>{" "}
          or{" "}
          <Link href="/import" className="font-medium text-foreground underline">
            import from Excel
          </Link>{" "}
          first.
        </div>
      ) : null}

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-negative/25 bg-negative/5 px-4 py-3 text-[13px] text-negative">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[200px] sm:flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, client, code…"
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-[13px]"
          />
        </div>
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-2.5 text-[13px]"
        >
          <option value="all">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-2.5 text-[13px]"
        >
          <option value="all">All payment states</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
        </select>
        <select
          value={currencyFilter}
          onChange={(e) => setCurrencyFilter(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-2.5 text-[13px]"
        >
          <option value="all">All currencies</option>
          <option value="USD">USD</option>
          <option value="VND">VND</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="h-9 rounded-lg border border-border bg-background px-2.5 text-[13px]"
        >
          <option value="date_desc">Newest first</option>
          <option value="date_asc">Oldest first</option>
          <option value="amount_desc">Highest amount</option>
          <option value="due_asc">Soonest due</option>
        </select>
      </div>

      <DashboardCard
        icon={<Briefcase className="h-4 w-4" />}
        title="Jobs"
        subtitle={`${filteredJobs.length} of ${initialJobs.length}`}
        footerLeft={`Showing ${filteredJobs.length} job(s)`}
      >
        {filteredJobs.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
            No matching jobs found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border text-[12px] text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Client</th>
                  <th className="py-2 pr-3 font-medium">Project</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 text-right font-medium">Amount</th>
                  <th className="py-2 pr-3 text-right font-medium">Paid</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-surface-muted/50">
                    <td className="tabular-nums py-2.5 pr-3 whitespace-nowrap text-[12px] text-muted">
                      {job.jobDate}
                    </td>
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
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openPaymentModal(job)}
                          title="Record payment"
                          className="rounded-md p-1.5 text-muted hover:bg-border/50 hover:text-foreground"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditJob(job)}
                          title="Edit job"
                          className="rounded-md p-1.5 text-muted hover:bg-border/50 hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job)}
                          title="Delete job"
                          className="rounded-md p-1.5 text-muted hover:bg-negative/10 hover:text-negative"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardCard>

      {/* Add/Edit Job Modal */}
      {jobModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form
            onSubmit={handleSaveJob}
            className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-lg"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">
                {jobModal.id ? "Edit job" : "Add job"}
              </h2>
              <button
                type="button"
                onClick={() => setJobModal(null)}
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[12px] font-medium">Client</label>
                <select
                  required
                  value={jobModal.clientId}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, clientId: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[12px] font-medium">Project title</label>
                <input
                  required
                  value={jobModal.title}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, title: e.target.value })
                  }
                  placeholder="e.g. Video Real estate"
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Job code</label>
                <input
                  value={jobModal.code}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, code: e.target.value })
                  }
                  placeholder="Optional"
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Category</label>
                <select
                  value={jobModal.type}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, type: e.target.value as JobType })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {JOB_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Amount</label>
                <input
                  required
                  value={jobModal.amount}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, amount: e.target.value })
                  }
                  placeholder={jobModal.currency === "USD" ? "80.00" : "1500000"}
                  className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Currency</label>
                <select
                  value={jobModal.currency}
                  onChange={(e) =>
                    setJobModal({
                      ...jobModal,
                      currency: e.target.value as Currency,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Job date</label>
                <input
                  type="date"
                  required
                  value={jobModal.jobDate}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, jobDate: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">
                  Due date (auto +terms if blank)
                </label>
                <input
                  type="date"
                  value={jobModal.dueDate}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, dueDate: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">Work status</label>
                <select
                  value={jobModal.workStatus}
                  onChange={(e) =>
                    setJobModal({
                      ...jobModal,
                      workStatus: e.target.value as WorkStatus,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {WORK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              {jobModal.currency === "USD" ? (
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">FX rate to VND</label>
                  <input
                    type="number"
                    min={1}
                    value={jobModal.fxRateToVnd}
                    onChange={(e) =>
                      setJobModal({ ...jobModal, fxRateToVnd: e.target.value })
                    }
                    className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
              ) : null}

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[12px] font-medium">Notes</label>
                <textarea
                  rows={2}
                  value={jobModal.notes}
                  onChange={(e) =>
                    setJobModal({ ...jobModal, notes: e.target.value })
                  }
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-[13px]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJobModal(null)}
                className="h-9 rounded-lg border border-border px-3 text-[13px] font-medium hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save job
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Payment Modal */}
      {paymentModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold">Record payment</h2>
                <p className="text-[12px] text-muted">
                  {paymentModal.job.title} · Remaining{" "}
                  <span className="tabular-nums font-medium text-foreground">
                    {formatMoney(
                      paymentModal.job.derived.outstandingMinor,
                      paymentModal.job.currency,
                    )}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">
                    Amount ({paymentModal.job.currency})
                  </label>
                  <input
                    required
                    value={paymentModal.amount}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, amount: e.target.value })
                    }
                    className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">Fee (optional)</label>
                  <input
                    value={paymentModal.fee}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, fee: e.target.value })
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
                    value={paymentModal.paidAt}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, paidAt: e.target.value })
                    }
                    className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">Method</label>
                  <input
                    value={paymentModal.method}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, method: e.target.value })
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
                  value={paymentModal.reference}
                  onChange={(e) =>
                    setPaymentModal({
                      ...paymentModal,
                      reference: e.target.value,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPaymentModal(null)}
                  className="h-9 rounded-lg border border-border px-3 text-[13px] font-medium hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Save payment
                </button>
              </div>
            </form>

            {paymentModal.job.payments.length > 0 ? (
              <div className="mt-4 border-t border-border pt-3">
                <p className="mb-2 text-[12px] font-medium text-muted">
                  Existing payments
                </p>
                <ul className="space-y-1.5 text-[12px]">
                  {paymentModal.job.payments.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-surface-muted px-2.5 py-1.5"
                    >
                      <span className="tabular-nums">
                        <strong>
                          {formatMoney(p.amountMinor, paymentModal.job.currency)}
                        </strong>{" "}
                        · {p.paidAt}
                        {p.method ? ` · ${p.method}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(p.id)}
                        className="text-muted hover:text-negative"
                        title="Delete payment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
