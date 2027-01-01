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
import { JobEditModal } from "@/components/job-edit-modal";
import type { Currency } from "@/db/schema";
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

interface PaymentFormState {
  job: JobWithDerived;
  editingPaymentId: string | null;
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
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "amount_desc" | "due_asc">(
    "date_desc",
  );
  const [jobModalOpen, setJobModalOpen] = useState(
    () => autoOpenAdd && dbConfigured && clients.length > 0,
  );
  const [editingJob, setEditingJob] = useState<JobWithDerived | null>(null);
  const [paymentModal, setPaymentModal] = useState<PaymentFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = initialJobs.filter((job) => {
      if (clientFilter !== "all" && job.clientId !== clientFilter) return false;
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
  }, [initialJobs, search, clientFilter, statusFilter, sortBy]);

  function openAddJob() {
    setError(null);
    setEditingJob(null);
    setJobModalOpen(true);
  }

  function openEditJob(job: JobWithDerived) {
    setError(null);
    setEditingJob(job);
    setJobModalOpen(true);
  }

  function openPaymentModal(job: JobWithDerived) {
    setError(null);
    const remaining = job.derived.outstandingMinor;
    setPaymentModal({
      job,
      editingPaymentId: null,
      amount: remaining > 0 ? minorToInputString(remaining, job.currency) : "",
      fee: "0",
      paidAt: getTodayIsoDate(),
      method: "PayPal",
      reference: "",
      note: "",
    });
  }

  function startEditPayment(payment: JobWithDerived["payments"][number]) {
    if (!paymentModal) return;
    setError(null);
    setPaymentModal({
      ...paymentModal,
      editingPaymentId: payment.id,
      amount: minorToInputString(payment.amountMinor, paymentModal.job.currency),
      fee: minorToInputString(payment.feeMinor, paymentModal.job.currency),
      paidAt: payment.paidAt,
      method: payment.method ?? "",
      reference: payment.reference ?? "",
      note: payment.note ?? "",
    });
  }

  function cancelEditPayment() {
    if (!paymentModal) return;
    const remaining = paymentModal.job.derived.outstandingMinor;
    setPaymentModal({
      ...paymentModal,
      editingPaymentId: null,
      amount:
        remaining > 0
          ? minorToInputString(remaining, paymentModal.job.currency)
          : "",
      fee: "0",
      paidAt: getTodayIsoDate(),
      method: "PayPal",
      reference: "",
      note: "",
    });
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
      const isEditing = Boolean(paymentModal.editingPaymentId);
      const url = isEditing
        ? `/api/payments/${paymentModal.editingPaymentId}`
        : "/api/payments";
      const res = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEditing
            ? {
                amountMinor,
                feeMinor,
                paidAt: paymentModal.paidAt,
                method: paymentModal.method || null,
                reference: paymentModal.reference || null,
                note: paymentModal.note || null,
              }
            : {
                jobId: paymentModal.job.id,
                amountMinor,
                feeMinor,
                paidAt: paymentModal.paidAt,
                method: paymentModal.method || null,
                reference: paymentModal.reference || null,
                note: paymentModal.note || null,
              },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ??
            (isEditing ? "Failed to update payment." : "Failed to record payment."),
        );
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
                      <button
                        type="button"
                        onClick={() => openEditJob(job)}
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
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPaymentModal(job)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted"
                        >
                          <CreditCard className="h-3.5 w-3.5 text-muted" />
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditJob(job)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted"
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job)}
                          title="Delete job"
                          aria-label="Delete job"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-muted hover:bg-negative/10 hover:text-negative"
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
      {jobModalOpen ? (
        <JobEditModal
          key={editingJob?.id ?? "new"}
          job={editingJob}
          clients={clients}
          defaultUsdRate={defaultUsdRate}
          onClose={() => {
            setJobModalOpen(false);
            setEditingJob(null);
          }}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {/* Payment Modal */}
      {paymentModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold">
                  {paymentModal.editingPaymentId ? "Edit payment" : "Record payment"}
                </h2>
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
                aria-label="Close modal"
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error ? (
              <div
                role="alert"
                className="mb-3 flex items-center gap-2 rounded-lg border border-negative/25 bg-negative/5 px-3 py-2 text-[12px] text-negative"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <form onSubmit={handleSavePayment} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12px] font-medium">
                    Amount (USD)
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
                {paymentModal.editingPaymentId ? (
                  <button
                    type="button"
                    onClick={cancelEditPayment}
                    className="mr-auto h-9 rounded-lg border border-border px-3 text-[13px] font-medium hover:bg-surface-muted"
                  >
                    Cancel edit
                  </button>
                ) : null}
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
                  {paymentModal.editingPaymentId ? "Update payment" : "Save payment"}
                </button>
              </div>
            </form>

            {paymentModal.job.payments.length > 0 ? (
              <div className="mt-4 border-t border-border pt-3">
                <p className="mb-2 text-[12px] font-medium text-muted">
                  Existing payments
                </p>
                <ul className="space-y-1.5 text-[12px]">
                  {paymentModal.job.payments.map((p) => {
                    const isActive = paymentModal.editingPaymentId === p.id;
                    return (
                      <li
                        key={p.id}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5",
                          isActive
                            ? "bg-primary/5 ring-1 ring-primary/30"
                            : "bg-surface-muted",
                        )}
                      >
                        <span className="tabular-nums min-w-0 truncate">
                          <strong>
                            {formatMoney(p.amountMinor, paymentModal.job.currency)}
                          </strong>{" "}
                          · {p.paidAt}
                          {p.method ? ` · ${p.method}` : ""}
                        </span>
                        <div className="inline-flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditPayment(p)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-foreground hover:bg-border/60"
                            title="Edit payment"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePayment(p.id)}
                            className="rounded p-1 text-muted hover:text-negative"
                            title="Delete payment"
                            aria-label="Delete payment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
