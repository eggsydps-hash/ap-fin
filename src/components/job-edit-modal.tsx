"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import {
  JOB_TYPES,
  WORK_STATUSES,
  type Currency,
  type JobType,
  type WorkStatus,
} from "@/db/schema";
import { getTodayIsoDate } from "@/lib/dates";
import { parseMoneyToMinorUnits } from "@/lib/money";
import type { JobWithDerived } from "@/lib/queries";

export interface JobEditModalProps {
  job: JobWithDerived | null;
  clients: Array<{ id: string; name: string }>;
  defaultClientId?: string;
  defaultUsdRate?: number;
  onClose: () => void;
  onSaved: () => void;
}

function minorToInputString(minor: number, currency: Currency): string {
  if (currency === "VND") return String(minor);
  const dollars = Math.floor(minor / 100);
  const cents = Math.abs(minor % 100);
  return cents === 0
    ? String(dollars)
    : `${dollars}.${String(cents).padStart(2, "0")}`;
}

export function JobEditModal({
  job,
  clients,
  defaultClientId,
  defaultUsdRate = 25000,
  onClose,
  onSaved,
}: JobEditModalProps) {
  const [localClients, setLocalClients] = useState(clients);
  const [clientId, setClientId] = useState(
    job?.clientId ?? defaultClientId ?? clients[0]?.id ?? "",
  );
  const [creatingClient, setCreatingClient] = useState(clients.length === 0);
  const [newClientName, setNewClientName] = useState("");
  const [newClientContact, setNewClientContact] = useState("");
  const [title, setTitle] = useState(job?.title ?? "");
  const [code, setCode] = useState(job?.code ?? "");
  const [type, setType] = useState<JobType>(job?.type ?? "Custom");
  const [amount, setAmount] = useState(
    job ? minorToInputString(job.amountMinor, job.currency) : "",
  );
  const [jobDate, setJobDate] = useState(job?.jobDate ?? getTodayIsoDate());
  const [dueDate, setDueDate] = useState(job?.dueDate ?? "");
  const [workStatus, setWorkStatus] = useState<WorkStatus>(
    job?.workStatus ?? "in_progress",
  );
  const [notes, setNotes] = useState(job?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const amountMinor = parseMoneyToMinorUnits(amount, "USD");
    if (amountMinor === null || amountMinor < 0) {
      setError("Enter a valid non-negative amount.");
      return;
    }

    setSaving(true);
    try {
      let targetClientId = clientId;
      if (creatingClient) {
        const trimmedName = newClientName.trim();
        if (!trimmedName) {
          setError("Enter a client name.");
          setSaving(false);
          return;
        }
        const clientRes = await fetch("/api/clients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            contact: newClientContact.trim() || null,
          }),
        });
        const clientData = (await clientRes.json().catch(() => ({}))) as {
          error?: string;
          client?: { id?: string };
        };
        if (!clientRes.ok || !clientData.client?.id) {
          setError(clientData.error ?? "Failed to create client.");
          setSaving(false);
          return;
        }
        targetClientId = clientData.client.id;
        setLocalClients((prev) => [
          ...prev,
          { id: clientData.client!.id!, name: trimmedName },
        ]);
        setClientId(targetClientId);
        setCreatingClient(false);
        setNewClientName("");
        setNewClientContact("");
      }

      const payload = {
        clientId: targetClientId,
        code: code || null,
        title,
        type,
        amountMinor,
        currency: "USD" as const,
        fxRateToVnd: job?.fxRateToVnd ?? defaultUsdRate,
        jobDate,
        dueDate: dueDate || null,
        workStatus,
        notes: notes || null,
      };

      const res = await fetch(job ? `/api/jobs/${job.id}` : "/api/jobs", {
        method: job ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save job.");
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Network error while saving job.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-lg"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">
            {job ? "Edit job" : "Add job"}
          </h2>
          <button
            type="button"
            onClick={onClose}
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[12px] font-medium">Client</label>
              {localClients.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setCreatingClient((prev) => !prev);
                  }}
                  className="text-[12px] font-medium text-foreground underline underline-offset-2 hover:opacity-80"
                >
                  {creatingClient ? "Choose existing" : "+ New client"}
                </button>
              ) : null}
            </div>
            {creatingClient ? (
              <div className="space-y-2 rounded-lg border border-border bg-surface-muted/40 p-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted">
                    New client name
                  </label>
                  <input
                    required
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="e.g. Acme Studio"
                    className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted">
                    Contact / PayPal email
                  </label>
                  <input
                    value={newClientContact}
                    onChange={(e) => setNewClientContact(e.target.value)}
                    placeholder="Optional"
                    className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                  />
                </div>
              </div>
            ) : (
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
              >
                {localClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label className="text-[12px] font-medium">Project title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Video Real estate"
              className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium">Job code</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Optional"
              className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium">Category</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as JobType)}
              className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
            >
              {JOB_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label className="text-[12px] font-medium">Amount (USD)</label>
            <input
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="80.00"
              className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium">Job date</label>
            <input
              type="date"
              required
              value={jobDate}
              onChange={(e) => setJobDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium">
              {job ? "Due date (optional)" : "Due date (end of month if blank)"}
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label className="text-[12px] font-medium">Work status</label>
            <select
              value={workStatus}
              onChange={(e) => setWorkStatus(e.target.value as WorkStatus)}
              className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
            >
              {WORK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace("_", " ")}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 sm:col-span-2">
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
            onClick={onClose}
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
  );
}
