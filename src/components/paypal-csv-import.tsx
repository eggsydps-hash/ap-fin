"use client";

import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Upload,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { formatMoney } from "@/lib/money";
import type { PaypalCsrTxn } from "@/lib/import/paypal-csr";

interface MatchedTxn extends PaypalCsrTxn {
  dbPaymentCount: number;
  dbGrossMinor: number;
  dbFeeMinor: number;
  dbDates: string[];
  needsUpdate: boolean;
}

interface MismatchedTxn extends PaypalCsrTxn {
  dbPaymentCount: number;
  dbGrossMinor: number;
}

interface PreviewData {
  filename: string;
  dbConfigured: boolean;
  totals: { grossMinor: number; feeMinor: number; netMinor: number };
  ignoredCount: number;
  matched: MatchedTxn[];
  amountMismatches: MismatchedTxn[];
  unmatched: PaypalCsrTxn[];
}

export function PaypalCsvImport() {
  const router = useRouter();
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [result, setResult] = useState<{
    updatedTransactions: number;
    updatedPayments: number;
    skippedCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    if (!picked) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const form = new FormData();
      form.append("file", picked);
      const res = await fetch("/api/import/paypal/preview", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as PreviewData & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to read PayPal CSV.");
        return;
      }
      setPreview(data);
    } catch {
      setError("Network error while reading PayPal CSV.");
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  }

  async function handleApply() {
    if (!preview) return;
    const toApply = preview.matched.filter((t) => t.needsUpdate);
    if (toApply.length === 0) return;

    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/import/paypal/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactions: toApply.map((t) => ({
            date: t.date,
            description: t.description,
            grossMinor: t.grossMinor,
            feeMinor: t.feeMinor,
            netMinor: t.netMinor,
            txId: t.txId,
            email: t.email,
            name: t.name,
            invoiceId: t.invoiceId,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        updatedTransactions?: number;
        updatedPayments?: number;
        skippedCount?: number;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to apply PayPal updates.");
        return;
      }
      setResult({
        updatedTransactions: data.updatedTransactions ?? 0,
        updatedPayments: data.updatedPayments ?? 0,
        skippedCount: data.skippedCount ?? 0,
      });
      setPreview(null);
      router.refresh();
    } catch {
      setError("Network error while applying PayPal updates.");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setPreview(null);
    setResult(null);
    setError(null);
  }

  const pendingUpdateCount = preview
    ? preview.matched.filter((t) => t.needsUpdate).length
    : 0;

  return (
    <div className="space-y-5">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-negative/25 bg-negative/5 px-4 py-3 text-[13px] text-negative"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {result ? (
        <DashboardCard
          icon={<CheckCircle2 className="h-4 w-4 text-positive" />}
          title="PayPal reconciliation applied"
        >
          <div className="space-y-4">
            <p className="text-[14px] text-foreground">
              Updated <strong>{result.updatedTransactions}</strong> PayPal
              transaction(s) across <strong>{result.updatedPayments}</strong>{" "}
              job payment(s). Skipped <strong>{result.skippedCount}</strong>.
            </p>
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90"
            >
              Upload another CSV
            </button>
          </div>
        </DashboardCard>
      ) : null}

      {!preview && !result ? (
        <DashboardCard
          icon={<Upload className="h-4 w-4" />}
          title="Upload PayPal CSR report"
          subtitle=".csv up to 4 MB"
        >
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 px-6 py-12 text-center transition-colors hover:border-foreground/40">
            {loading ? (
              <Loader2 className="h-8 w-8 animate-spin text-muted" />
            ) : (
              <FileText className="h-8 w-8 text-muted" />
            )}
            <p className="mt-3 text-[14px] font-medium text-foreground">
              {loading
                ? "Comparing against database…"
                : "Click to choose a PayPal CSR .csv file"}
            </p>
            <p className="mt-1 text-[12px] text-muted">
              Matches existing payments by Transaction ID, ignores holds &
              currency conversions, and updates exact paid dates & fees.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelect}
              disabled={loading}
              className="sr-only"
            />
          </label>
        </DashboardCard>
      ) : null}

      {preview ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">Matched transactions</p>
              <p className="tabular-nums mt-1 text-[22px] font-semibold">
                {preview.matched.length}
              </p>
              <p className="text-[12px] text-muted">
                {pendingUpdateCount} need update
              </p>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">CSV Gross / Net</p>
              <p className="tabular-nums mt-1 text-[20px] font-semibold">
                {formatMoney(preview.totals.grossMinor, "USD")}
              </p>
              <p className="tabular-nums text-[12px] text-muted">
                Net {formatMoney(preview.totals.netMinor, "USD")} · Fees{" "}
                {formatMoney(preview.totals.feeMinor, "USD")}
              </p>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">Mismatches / Unmatched</p>
              <p className="tabular-nums mt-1 text-[22px] font-semibold">
                {preview.amountMismatches.length} / {preview.unmatched.length}
              </p>
              <p className="text-[12px] text-muted">Require manual review</p>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">Ignored non-income rows</p>
              <p className="tabular-nums mt-1 text-[22px] font-semibold">
                {preview.ignoredCount}
              </p>
              <p className="text-[12px] text-muted">Holds, conversions, out</p>
            </div>
          </div>

          {preview.amountMismatches.length > 0 ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
              <p className="font-semibold">
                {preview.amountMismatches.length} amount mismatch(es) (skipped)
              </p>
              <ul className="mt-1 list-disc pl-5">
                {preview.amountMismatches.map((m) => (
                  <li key={m.txId} className="tabular-nums">
                    {m.date} · <span className="font-mono">{m.txId}</span> ·{" "}
                    {m.name}: CSV {formatMoney(m.grossMinor, "USD")} vs DB{" "}
                    {formatMoney(m.dbGrossMinor, "USD")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.unmatched.length > 0 ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
              <p className="font-semibold">
                {preview.unmatched.length} unmatched transaction(s) (no DB
                payment with this Transaction ID)
              </p>
              <ul className="mt-1 list-disc pl-5">
                {preview.unmatched.slice(0, 15).map((u) => (
                  <li key={u.txId} className="tabular-nums">
                    {u.date} · <span className="font-mono">{u.txId}</span> ·{" "}
                    {u.name} ({formatMoney(u.grossMinor, "USD")})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <DashboardCard
            icon={<FileText className="h-4 w-4" />}
            title={`Matched transactions — ${preview.filename}`}
            subtitle={`${pendingUpdateCount} will update, ${preview.matched.length - pendingUpdateCount} already up to date`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-border text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">PayPal Date</th>
                    <th className="py-2 pr-3 font-medium">Transaction ID</th>
                    <th className="py-2 pr-3 font-medium">From</th>
                    <th className="py-2 pr-3 text-right font-medium">Gross</th>
                    <th className="py-2 pr-3 text-right font-medium">
                      Fee (CSV / DB)
                    </th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {preview.matched.map((t) => (
                    <tr key={t.txId}>
                      <td className="tabular-nums py-2 pr-3 whitespace-nowrap">
                        {t.date}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px]">
                        {t.txId}
                      </td>
                      <td className="py-2 pr-3">{t.name || t.email}</td>
                      <td className="tabular-nums py-2 pr-3 text-right font-medium">
                        {formatMoney(t.grossMinor, "USD")}
                      </td>
                      <td className="tabular-nums py-2 pr-3 text-right text-muted">
                        {formatMoney(t.feeMinor, "USD")} /{" "}
                        {formatMoney(t.dbFeeMinor, "USD")}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {t.needsUpdate ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                            Will update
                          </span>
                        ) : (
                          <span className="rounded bg-positive/10 px-1.5 py-0.5 text-[11px] font-medium text-positive">
                            Up to date
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-[13px] font-medium text-foreground hover:bg-surface-muted"
              >
                Choose another file
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={
                  loading || !preview.dbConfigured || pendingUpdateCount === 0
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Apply updates ({pendingUpdateCount})
              </button>
            </div>
          </DashboardCard>
        </div>
      ) : null}
    </div>
  );
}
