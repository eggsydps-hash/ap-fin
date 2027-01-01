"use client";

import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Loader2,
  RotateCcw,
  Upload,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { formatMoney } from "@/lib/money";
import {
  IMPORT_FIELDS,
  IMPORT_FIELD_LABELS,
  REQUIRED_IMPORT_FIELDS,
  type ColumnMapping,
  type CommitDefaults,
  type ImportPreviewResult,
  type ParsedSheetData,
} from "@/lib/import/types";
import { cn } from "@/lib/utils";

type WizardStep = "upload" | "map" | "preview" | "done";

interface PreviewResponse extends ImportPreviewResult {
  duplicateCount: number;
  dbConfigured: boolean;
  paypalMatchedCount: number;
}

interface BatchRecord {
  id: string;
  filename: string;
  importedAt: string;
  rowsTotal: number;
  rowsImported: number;
  rowsSkipped: number;
  status: string;
  editedJobCount: number;
}

const DEFAULT_OPTIONS: CommitDefaults = {
  defaultCurrency: "USD",
  defaultFxRateToVnd: 25000,
  defaultPaymentTermsDays: 14,
  defaultWorkStatus: "in_progress",
  defaultMarkPaid: false,
  missingPaidDateStrategy: "job_date",
};

export function ImportWizard() {
  const [step, setStep] = useState<WizardStep>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [filename, setFilename] = useState<string>("");
  const [sheets, setSheets] = useState<ParsedSheetData[]>([]);
  const [hasPaypalSheet, setHasPaypalSheet] = useState(false);
  const [usePaypalSheet, setUsePaypalSheet] = useState(true);
  const [selectedSheetName, setSelectedSheetName] = useState("");
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [defaults, setDefaults] = useState<CommitDefaults>(DEFAULT_OPTIONS);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [commitResult, setCommitResult] = useState<{
    importedCount: number;
    duplicateCount: number;
    paymentCount: number;
  } | null>(null);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSheet = sheets.find((s) => s.name === selectedSheetName) ?? null;

  const loadBatches = useCallback(async () => {
    try {
      const res = await fetch("/api/import/batches");
      if (!res.ok) return;
      const data = (await res.json()) as { batches?: BatchRecord[] };
      setBatches(data.batches ?? []);
    } catch {
      // Ignore transient history fetch errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/import/batches")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { batches?: BatchRecord[] } | null) => {
        if (!cancelled && data?.batches) {
          setBatches(data.batches);
        }
      })
      .catch(() => {
        // Ignore transient history fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    if (!picked) return;
    setError(null);
    setLoading(true);

    try {
      const form = new FormData();
      form.append("file", picked);
      const res = await fetch("/api/import/parse", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        filename?: string;
        hasPaypalSheet?: boolean;
        sheets?: ParsedSheetData[];
      };

      if (!res.ok || !data.sheets) {
        setError(data.error ?? "Failed to read workbook.");
        return;
      }

      setFile(picked);
      setFilename(data.filename ?? picked.name);
      setSheets(data.sheets);
      setHasPaypalSheet(Boolean(data.hasPaypalSheet));

      const first =
        data.sheets.find((s) => s.name.toLowerCase() === "done jobs") ??
        data.sheets.find((s) => s.name.toLowerCase() === "jobs") ??
        data.sheets[0];
      if (first) {
        setSelectedSheetName(first.name);
        setMapping(first.suggestedMapping);
        if (first.name.toLowerCase() === "done jobs") {
          setDefaults((prev) => ({
            ...prev,
            defaultWorkStatus: "delivered",
          }));
        }
      }
      setStep("map");
    } catch {
      setError("Network error while reading Excel file.");
    } finally {
      setLoading(false);
    }
  }

  function handleSheetChange(sheetName: string) {
    setSelectedSheetName(sheetName);
    const next = sheets.find((s) => s.name === sheetName);
    if (next) {
      setMapping(next.suggestedMapping);
      if (next.name.toLowerCase() === "done jobs") {
        setDefaults((prev) => ({ ...prev, defaultWorkStatus: "delivered" }));
      } else if (next.name.toLowerCase() === "jobs") {
        setDefaults((prev) => ({ ...prev, defaultWorkStatus: "in_progress" }));
      }
    }
  }

  async function handlePreview() {
    if (!file || !selectedSheetName) return;
    setError(null);

    const missing = REQUIRED_IMPORT_FIELDS.filter(
      (field) => mapping[field] === null || mapping[field] === undefined,
    );
    if (missing.length > 0) {
      setError(
        `Please map required columns: ${missing.map((f) => IMPORT_FIELD_LABELS[f]).join(", ")}.`,
      );
      return;
    }

    setLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("sheetName", selectedSheetName);
      form.append("mapping", JSON.stringify(mapping));
      form.append("defaults", JSON.stringify(defaults));
      form.append("usePaypalSheet", String(usePaypalSheet));

      const res = await fetch("/api/import/preview", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as PreviewResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to build preview.");
        return;
      }
      setPreview(data);
      setStep("preview");
    } catch {
      setError("Network error while previewing sheet.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCommit() {
    if (!preview || preview.validRows.length === 0) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: `${filename} (${selectedSheetName})`,
          rowsTotal:
            preview.validRows.length +
            preview.skippedRows.length +
            preview.errors.length,
          rowsSkipped: preview.skippedRows.length + preview.errors.length,
          rows: preview.validRows,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        importedCount?: number;
        duplicateCount?: number;
        paymentCount?: number;
      };
      if (!res.ok) {
        setError(data.error ?? "Import failed.");
        return;
      }
      setCommitResult({
        importedCount: data.importedCount ?? 0,
        duplicateCount: data.duplicateCount ?? 0,
        paymentCount: data.paymentCount ?? 0,
      });
      setStep("done");
      await loadBatches();
    } catch {
      setError("Network error while committing import.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUndo(batch: BatchRecord) {
    setError(null);
    const confirmEdited =
      batch.editedJobCount > 0
        ? window.confirm(
            `${batch.editedJobCount} job(s) in "${batch.filename}" were edited after import. Undo anyway?`,
          )
        : true;
    if (!confirmEdited) return;

    setLoading(true);
    try {
      const res = await fetch("/api/import/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: batch.id,
          confirmEdited: batch.editedJobCount > 0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Undo failed.");
        return;
      }
      await loadBatches();
    } finally {
      setLoading(false);
    }
  }

  function resetWizard() {
    setStep("upload");
    setFile(null);
    setFilename("");
    setSheets([]);
    setSelectedSheetName("");
    setMapping({});
    setPreview(null);
    setCommitResult(null);
    setError(null);
  }

  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium">
        {(
          [
            ["upload", "1. Upload"],
            ["map", "2. Map columns"],
            ["preview", "3. Preview"],
            ["done", "4. Done"],
          ] as Array<[WizardStep, string]>
        ).map(([id, label]) => (
          <span
            key={id}
            className={cn(
              "rounded-full px-3 py-1 border",
              step === id
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-surface-muted text-muted",
            )}
          >
            {label}
          </span>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-negative/25 bg-negative/5 px-4 py-3 text-[13px] text-negative"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Step 1: Upload */}
      {step === "upload" ? (
        <DashboardCard
          icon={<Upload className="h-4 w-4" />}
          title="Upload Excel workbook"
          subtitle=".xlsx up to 10 MB"
        >
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 px-6 py-12 text-center transition-colors hover:border-foreground/40">
            {loading ? (
              <Loader2 className="h-8 w-8 animate-spin text-muted" />
            ) : (
              <FileSpreadsheet className="h-8 w-8 text-muted" />
            )}
            <p className="mt-3 text-[14px] font-medium text-foreground">
              {loading ? "Reading workbook…" : "Click to choose an .xlsx file"}
            </p>
            <p className="mt-1 text-[12px] text-muted">
              Supports dd/mm/yyyy dates, Excel serial dates, 1.500.000 numbers,
              and $/đ symbols.
            </p>
            <input
              type="file"
              accept=".xlsx"
              onChange={handleFileSelect}
              disabled={loading}
              className="sr-only"
            />
          </label>
        </DashboardCard>
      ) : null}

      {/* Step 2: Sheet & Mapping */}
      {step === "map" && selectedSheet ? (
        <DashboardCard
          icon={<FileSpreadsheet className="h-4 w-4" />}
          title={`Map columns — ${filename}`}
          subtitle={`${selectedSheet.rowCount} data rows`}
          headerRight={
            <button
              type="button"
              onClick={resetWizard}
              className="text-[12px] font-medium text-muted hover:text-foreground"
            >
              Change file
            </button>
          }
        >
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground">
                  Sheet
                </label>
                <select
                  value={selectedSheetName}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  {sheets.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.rowCount} rows)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground">
                  Default currency
                </label>
                <select
                  value={defaults.defaultCurrency}
                  onChange={(e) =>
                    setDefaults((prev) => ({
                      ...prev,
                      defaultCurrency: e.target.value as "USD" | "VND",
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  <option value="USD">USD ($)</option>
                  <option value="VND">VND (₫)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground">
                  USD → VND rate (saved per record)
                </label>
                <input
                  type="number"
                  min={1}
                  value={defaults.defaultFxRateToVnd}
                  onChange={(e) =>
                    setDefaults((prev) => ({
                      ...prev,
                      defaultFxRateToVnd: Math.max(1, Number(e.target.value) || 25000),
                    }))
                  }
                  className="tabular-nums h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground">
                  Default work status (if blank)
                </label>
                <select
                  value={defaults.defaultWorkStatus}
                  onChange={(e) =>
                    setDefaults((prev) => ({
                      ...prev,
                      defaultWorkStatus: e.target.value as
                        | "in_progress"
                        | "delivered"
                        | "cancelled",
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  <option value="in_progress">In progress</option>
                  <option value="delivered">Delivered</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground">
                  If paid date is missing
                </label>
                <select
                  value={defaults.missingPaidDateStrategy}
                  onChange={(e) =>
                    setDefaults((prev) => ({
                      ...prev,
                      missingPaidDateStrategy: e.target.value as
                        | "job_date"
                        | "today"
                        | "custom",
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                >
                  <option value="job_date">Use job date (flagged)</option>
                  <option value="today">Use today (flagged)</option>
                  <option value="custom">Use custom date (flagged)</option>
                </select>
              </div>

              {defaults.missingPaidDateStrategy === "custom" ? (
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-foreground">
                    Custom payment date
                  </label>
                  <input
                    type="date"
                    value={defaults.customPaidDate ?? ""}
                    onChange={(e) =>
                      setDefaults((prev) => ({
                        ...prev,
                        customPaidDate: e.target.value,
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
                  />
                </div>
              ) : (
                <div className="flex items-end pb-1">
                  {hasPaypalSheet ? (
                    <label className="flex items-center gap-2 text-[13px] text-foreground">
                      <input
                        type="checkbox"
                        checked={usePaypalSheet}
                        onChange={(e) => setUsePaypalSheet(e.target.checked)}
                        className="h-4 w-4 rounded border-border"
                      />
                      Match dates & fees from <strong>Paypal</strong> sheet
                    </label>
                  ) : null}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {IMPORT_FIELDS.map((field) => {
                const required = REQUIRED_IMPORT_FIELDS.includes(field);
                return (
                  <div
                    key={field}
                    className="flex flex-col gap-1 rounded-xl border border-border/80 bg-surface-muted/40 p-3"
                  >
                    <label className="text-[12px] font-medium text-foreground">
                      {IMPORT_FIELD_LABELS[field]}
                      {required ? (
                        <span className="ml-1 text-negative">*</span>
                      ) : null}
                    </label>
                    <select
                      value={
                        mapping[field] === null || mapping[field] === undefined
                          ? ""
                          : String(mapping[field])
                      }
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field]:
                            e.target.value === "" ? null : Number(e.target.value),
                        }))
                      }
                      className="h-8 rounded-lg border border-border bg-background px-2 text-[12px]"
                    >
                      <option value="">— Skip —</option>
                      {selectedSheet.headers.map((header, idx) => (
                        <option key={`${header}-${idx}`} value={idx}>
                          {header || `Column ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={resetWizard}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-medium text-foreground hover:bg-surface-muted"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
              <button
                type="button"
                onClick={handlePreview}
                disabled={loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Preview rows
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </DashboardCard>
      ) : null}

      {/* Step 3: Preview */}
      {step === "preview" && preview ? (
        <div className="space-y-4">
          {!preview.dbConfigured ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
              <strong>DATABASE_URL</strong> is not configured yet. Preview works
              offline, and you can commit once Neon Postgres is connected.
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">Valid rows</p>
              <p className="tabular-nums mt-1 text-[22px] font-semibold">
                {preview.validRows.length}
              </p>
              <p className="text-[12px] text-muted">
                {preview.duplicateCount} already in DB
              </p>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">USD totals</p>
              <p className="tabular-nums mt-1 text-[20px] font-semibold">
                {formatMoney(preview.totals.USD.billedMinor, "USD")}
              </p>
              <p className="tabular-nums text-[12px] text-muted">
                Paid {formatMoney(preview.totals.USD.paidMinor, "USD")} · Unpaid{" "}
                {formatMoney(preview.totals.USD.unpaidMinor, "USD")}
              </p>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">VND totals</p>
              <p className="tabular-nums mt-1 text-[20px] font-semibold">
                {formatMoney(preview.totals.VND.billedMinor, "VND")}
              </p>
              <p className="tabular-nums text-[12px] text-muted">
                Paid {formatMoney(preview.totals.VND.paidMinor, "VND")} · Unpaid{" "}
                {formatMoney(preview.totals.VND.unpaidMinor, "VND")}
              </p>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[12px] text-muted">Skipped / Errors</p>
              <p className="tabular-nums mt-1 text-[22px] font-semibold">
                {preview.skippedRows.length} / {preview.errors.length}
              </p>
              <p className="text-[12px] text-muted">
                {preview.missingPaidDateCount} estimated paid date(s)
              </p>
            </div>
          </div>

          {preview.nearDuplicates.length > 0 ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
              <p className="font-semibold">Near-duplicate client names flagged</p>
              <ul className="mt-1 list-disc pl-5 text-[12px]">
                {preview.nearDuplicates.slice(0, 8).map((flag, i) => (
                  <li key={i}>
                    <strong>{flag.a}</strong> and <strong>{flag.b}</strong> (
                    {flag.reason})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <DashboardCard
            icon={<FileSpreadsheet className="h-4 w-4" />}
            title="Preview rows"
            subtitle={`Showing first ${Math.min(50, preview.validRows.length)} of ${preview.validRows.length}`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-border text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Row</th>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Code</th>
                    <th className="py-2 pr-3 font-medium">Client</th>
                    <th className="py-2 pr-3 font-medium">Title</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 text-right font-medium">Amount</th>
                    <th className="py-2 pr-3 font-medium">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {preview.validRows.slice(0, 50).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="tabular-nums py-2 pr-3 text-muted">
                        {row.rowNumber}
                      </td>
                      <td className="tabular-nums py-2 pr-3 whitespace-nowrap">
                        {row.jobDate}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px]">
                        {row.code ?? "—"}
                      </td>
                      <td className="py-2 pr-3">{row.clientName}</td>
                      <td className="max-w-[220px] truncate py-2 pr-3">
                        {row.title}
                      </td>
                      <td className="py-2 pr-3 text-muted">{row.type}</td>
                      <td className="tabular-nums py-2 pr-3 text-right font-medium">
                        {formatMoney(row.amountMinor, row.currency)}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {row.isPaid ? (
                          <span className="rounded bg-positive/10 px-1.5 py-0.5 text-[11px] font-medium text-positive">
                            Paid{row.paidDateEstimated ? " *" : ""}
                          </span>
                        ) : (
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">
                            Unpaid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.skippedRows.length > 0 ? (() => {
              const nonBlankSkipped = preview.skippedRows.filter(
                (r) => r.reason !== "Blank row",
              );
              const blankCount =
                preview.skippedRows.length - nonBlankSkipped.length;
              return (
                <details className="mt-4 rounded-xl border border-border bg-surface-muted/50 p-3 text-[12px] text-muted">
                  <summary className="cursor-pointer font-medium text-foreground">
                    Skipped {preview.skippedRows.length} row(s) —{" "}
                    {nonBlankSkipped.length} non-blank, {blankCount} blank
                  </summary>
                  {nonBlankSkipped.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {nonBlankSkipped.slice(0, 25).map((r) => (
                        <li key={r.rowNumber}>
                          Row {r.rowNumber}: {r.reason}
                          {r.sample ? ` (${r.sample})` : ""}
                        </li>
                      ))}
                      {nonBlankSkipped.length > 25 ? (
                        <li>…and {nonBlankSkipped.length - 25} more</li>
                      ) : null}
                    </ul>
                  ) : (
                    <p className="mt-2">
                      All skipped rows were empty trailing rows.
                    </p>
                  )}
                </details>
              );
            })() : null}

            {preview.errors.length > 0 ? (
              <div className="mt-4 rounded-xl border border-negative/25 bg-negative/5 p-3 text-[12px] text-negative">
                <p className="font-semibold">
                  {preview.errors.length} row error(s) (will be skipped)
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {preview.errors.slice(0, 10).map((e, i) => (
                    <li key={i}>
                      Row {e.rowNumber} ({e.field}): {e.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep("map")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-medium text-foreground hover:bg-surface-muted"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Edit mapping
              </button>
              <button
                type="button"
                onClick={handleCommit}
                disabled={
                  loading ||
                  !preview.dbConfigured ||
                  preview.validRows.length === 0
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Commit import ({preview.validRows.length} rows)
              </button>
            </div>
          </DashboardCard>
        </div>
      ) : null}

      {/* Step 4: Done */}
      {step === "done" && commitResult ? (
        <DashboardCard
          icon={<CheckCircle2 className="h-4 w-4 text-positive" />}
          title="Import complete"
          subtitle={filename}
        >
          <div className="space-y-4">
            <p className="text-[14px] text-foreground">
              Imported <strong>{commitResult.importedCount}</strong> job(s) and{" "}
              <strong>{commitResult.paymentCount}</strong> payment(s). Skipped{" "}
              <strong>{commitResult.duplicateCount}</strong> duplicate(s).
            </p>
            <button
              type="button"
              onClick={resetWizard}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90"
            >
              Import another sheet
            </button>
          </div>
        </DashboardCard>
      ) : null}

      {/* Import history & undo */}
      {batches.length > 0 ? (
        <DashboardCard
          icon={<History className="h-4 w-4" />}
          title="Recent import batches"
          subtitle="Undo removes jobs & payments from that batch"
        >
          <div className="divide-y divide-border/60 text-[13px]">
            {batches.map((batch, idx) => (
              <div
                key={batch.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <div>
                  <p className="font-medium text-foreground">{batch.filename}</p>
                  <p className="tabular-nums text-[12px] text-muted">
                    {batch.rowsImported} imported · {batch.rowsSkipped} skipped
                    · {new Date(batch.importedAt).toLocaleString()}
                    {batch.editedJobCount > 0 ? (
                      <span className="ml-2 text-amber-700">
                        ({batch.editedJobCount} edited)
                      </span>
                    ) : null}
                  </p>
                </div>
                {batch.status === "completed" && idx === 0 ? (
                  <button
                    type="button"
                    onClick={() => handleUndo(batch)}
                    disabled={loading}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[12px] font-medium text-negative hover:bg-negative/5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Undo last batch
                  </button>
                ) : (
                  <span className="text-[12px] capitalize text-muted">
                    {batch.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </DashboardCard>
      ) : null}
    </div>
  );
}
