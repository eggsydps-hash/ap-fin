"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Plus, Users, X } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import type { Currency } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import type { ClientWithStats } from "@/lib/queries";

interface ClientsViewProps {
  initialClients: ClientWithStats[];
  dbConfigured: boolean;
  baseCurrency?: Currency;
}

export function ClientsView({
  initialClients,
  dbConfigured,
  baseCurrency = "USD",
}: ClientsViewProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [socialUrl, setSocialUrl] = useState("");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, contact, socialUrl, source, notes }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to create client.");
        return;
      }
      setModalOpen(false);
      setName("");
      setContact("");
      setSocialUrl("");
      setSource("");
      setNotes("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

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
        <button
          type="button"
          onClick={() => {
            setError(null);
            setModalOpen(true);
          }}
          disabled={!dbConfigured}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add client
        </button>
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
        footerLeft="Totals shown in VND using saved record rates"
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
                  <th className="py-2 text-right font-medium">Avg days to pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {initialClients.map((c) => {
                  const receivedMinor =
                    baseCurrency === "USD"
                      ? c.receivedUsdMinor
                      : c.receivedVndMinor;
                  const unpaidMinor =
                    baseCurrency === "USD"
                      ? c.unpaidUsdMinor
                      : c.unpaidVndMinor;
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
                    <td className="tabular-nums py-2.5 pr-3 text-right font-medium">
                      {formatMoney(receivedMinor, baseCurrency)}
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right">
                      <span
                        className={
                          unpaidMinor > 0
                            ? "font-medium text-negative"
                            : "text-muted"
                        }
                      >
                        {formatMoney(unpaidMinor, baseCurrency)}
                      </span>
                    </td>
                    <td className="tabular-nums py-2.5 text-right text-muted">
                      {c.avgDaysToPay !== null ? `${c.avgDaysToPay}d` : "—"}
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
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Add client</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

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
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save client
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
