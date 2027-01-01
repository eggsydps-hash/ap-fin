"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  GitMerge,
  Loader2,
  Pencil,
  Plus,
  Users,
  X,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { formatMoney } from "@/lib/money";
import type { ClientWithStats } from "@/lib/queries";

interface ClientsViewProps {
  initialClients: ClientWithStats[];
  dbConfigured: boolean;
}

export function ClientsView({
  initialClients,
  dbConfigured,
}: ClientsViewProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientWithStats | null>(
    null,
  );
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [socialUrl, setSocialUrl] = useState("");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [mergeOpen, setMergeOpen] = useState(false);
  const [sourceClientId, setSourceClientId] = useState("");
  const [targetClientId, setTargetClientId] = useState("");
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);

  function openAddClient() {
    setError(null);
    setModalError(null);
    setEditingClient(null);
    setName("");
    setContact("");
    setSocialUrl("");
    setSource("");
    setNotes("");
    setModalOpen(true);
  }

  function openEditClient(client: ClientWithStats) {
    setError(null);
    setModalError(null);
    setEditingClient(client);
    setName(client.name);
    setContact(client.contact ?? "");
    setSocialUrl(client.socialUrl ?? "");
    setSource(client.source ?? "");
    setNotes(client.notes ?? "");
    setModalOpen(true);
  }

  function openMergeModal() {
    setError(null);
    setMergeError(null);
    setSourceClientId(initialClients[1]?.id ?? "");
    setTargetClientId(initialClients[0]?.id ?? "");
    setMergeOpen(true);
  }

  async function handleSaveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const url = editingClient
        ? `/api/clients/${editingClient.id}`
        : "/api/clients";
      const res = await fetch(url, {
        method: editingClient ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, contact, socialUrl, source, notes }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setModalError(
          data.error ??
            (editingClient
              ? "Failed to update client."
              : "Failed to create client."),
        );
        return;
      }
      setModalOpen(false);
      setEditingClient(null);
      router.refresh();
    } catch {
      setModalError("Network error while saving client.");
    } finally {
      setSaving(false);
    }
  }

  async function handleMergeClients(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMergeError(null);

    if (!sourceClientId || !targetClientId) {
      setMergeError("Select both clients.");
      return;
    }
    if (sourceClientId === targetClientId) {
      setMergeError("Source and target clients must be different.");
      return;
    }

    setMerging(true);
    try {
      const res = await fetch("/api/clients/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceClientId, targetClientId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMergeError(data.error ?? "Failed to merge clients.");
        return;
      }
      setMergeOpen(false);
      router.refresh();
    } catch {
      setMergeError("Network error while merging clients.");
    } finally {
      setMerging(false);
    }
  }

  const mergeSource = initialClients.find((c) => c.id === sourceClientId);
  const mergeTarget = initialClients.find((c) => c.id === targetClientId);

  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
            Clients
          </h1>
          <p className="text-[13px] text-muted">
            Totals, unpaid balances, average days to pay, and job history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {initialClients.length >= 2 ? (
            <button
              type="button"
              onClick={openMergeModal}
              disabled={!dbConfigured}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[13px] font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
            >
              <GitMerge className="h-4 w-4 text-muted" />
              Merge clients
            </button>
          ) : null}
          <button
            type="button"
            onClick={openAddClient}
            disabled={!dbConfigured}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add client
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-negative/25 bg-negative/5 px-4 py-3 text-[13px] text-negative">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <DashboardCard
        icon={<Users className="h-4 w-4" />}
        title="Client directory"
        subtitle={`${initialClients.length} clients`}
        footerLeft="All totals in USD"
      >
        {initialClients.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
            No clients yet. Add one or import from Excel.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border text-[12px] text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Client</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 pr-3 text-right font-medium">Jobs</th>
                  <th className="py-2 pr-3 text-right font-medium">Received</th>
                  <th className="py-2 pr-3 text-right font-medium">Unpaid</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Avg days to pay
                  </th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {initialClients.map((c) => {
                  const receivedMinor = c.receivedUsdMinor;
                  const unpaidMinor = c.unpaidUsdMinor;
                  return (
                    <tr key={c.id} className="hover:bg-surface-muted/50">
                      <td className="py-2.5 pr-3">
                        <Link
                          href={`/clients/${c.id}`}
                          className="inline-flex items-center gap-2 font-medium text-foreground hover:underline"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: c.color }}
                          />
                          {c.name}
                        </Link>
                        {c.contact ? (
                          <p className="pl-4.5 text-[11px] text-muted">
                            {c.contact}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 text-[12px] text-muted">
                        {c.source ?? "—"}
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right">
                        {c.jobCount}
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right">
                        <p className="font-medium text-foreground">
                          {formatMoney(receivedMinor, "USD")}
                        </p>
                        {c.feeUsdMinor > 0 ? (
                          <p className="text-[11px] text-muted">
                            Net {formatMoney(c.netReceivedUsdMinor, "USD")}
                          </p>
                        ) : null}
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right">
                        <span
                          className={
                            unpaidMinor > 0
                              ? "font-medium text-negative"
                              : "text-muted"
                          }
                        >
                          {formatMoney(unpaidMinor, "USD")}
                        </span>
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                        {c.avgDaysToPay !== null ? `${c.avgDaysToPay}d` : "—"}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditClient(c)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-surface-muted"
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </DashboardCard>

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form
            onSubmit={handleSaveClient}
            className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">
                {editingClient ? "Edit client" : "Add client"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError ? (
              <div
                role="alert"
                className="mb-3 flex items-center gap-2 rounded-lg border border-negative/25 bg-negative/5 px-3 py-2 text-[12px] text-negative"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">
                  Contact / PayPal email
                </label>
                <input
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Social URL</label>
                <input
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Source</label>
                <input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="e.g. referral, instagram"
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-[13px]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
                Save client
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {mergeOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form
            onSubmit={handleMergeClients}
            className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">
                Merge duplicate client
              </h2>
              <button
                type="button"
                onClick={() => setMergeOpen(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mergeError ? (
              <div
                role="alert"
                className="mb-3 flex items-center gap-2 rounded-lg border border-negative/25 bg-negative/5 px-3 py-2 text-[12px] text-negative"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{mergeError}</span>
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium">
                  Duplicate client to remove
                </label>
                <select
                  required
                  value={sourceClientId}
                  onChange={(e) => setSourceClientId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {initialClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.jobCount} job{c.jobCount === 1 ? "" : "s"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium">
                  Client to keep
                </label>
                <select
                  required
                  value={targetClientId}
                  onChange={(e) => setTargetClientId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {initialClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.jobCount} job{c.jobCount === 1 ? "" : "s"})
                    </option>
                  ))}
                </select>
              </div>

              {mergeSource && mergeTarget && mergeSource.id !== mergeTarget.id ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-900">
                  <strong>{mergeSource.jobCount}</strong> job
                  {mergeSource.jobCount === 1 ? "" : "s"} from{" "}
                  <strong>{mergeSource.name}</strong> will be moved to{" "}
                  <strong>{mergeTarget.name}</strong>, and the duplicate{" "}
                  <strong>{mergeSource.name}</strong> client record will be
                  deleted. This cannot be undone.
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeOpen(false)}
                className="h-9 rounded-lg border border-border px-3 text-[13px] font-medium hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={merging}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {merging ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Merge clients
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
