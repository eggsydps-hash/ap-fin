import { z } from "zod";
import { parseMoneyToMinorUnits } from "@/lib/money";

export const MAX_CSV_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel body limit is 4.5 MB)

const REQUIRED_HEADERS = [
  "Date",
  "Description",
  "Currency",
  "Gross",
  "Fee",
  "Net",
  "Transaction ID",
  "From Email Address",
  "Name",
  "Invoice ID",
] as const;

export const paypalCsrTxnSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().max(200),
  grossMinor: z.number().int().positive(),
  feeMinor: z.number().int().min(0),
  netMinor: z.number().int(),
  txId: z.string().min(1).max(200),
  email: z.string().max(300),
  name: z.string().max(300),
  invoiceId: z.string().max(100),
});

export type PaypalCsrTxn = z.infer<typeof paypalCsrTxnSchema>;

export interface PaypalCsrParseResult {
  transactions: PaypalCsrTxn[];
  ignoredCount: number;
  totals: {
    grossMinor: number;
    feeMinor: number;
    netMinor: number;
  };
}

/**
 * RFC 4180 CSV parser supporting quoted fields, escaped quotes (""),
 * CRLF/LF newlines, and UTF-8 BOM stripping.
 */
export function parseCsvRows(csvText: string): string[][] {
  const cleaned = csvText.startsWith("\uFEFF") ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\r") {
      if (cleaned[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function parsePaypalDate(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return text;

  // PayPal CSR uses M/D/YYYY
  const mdy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (mdy) {
    const month = Number(mdy[1]);
    const day = Number(mdy[2]);
    const year = Number(mdy[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day
    ) {
      return null;
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  return null;
}

/**
 * Parses a PayPal Activity Download / CSR CSV file into incoming USD payment
 * transactions, ignoring holds, hold releases, currency conversions, and
 * outgoing payments.
 */
export function parsePaypalCsrCsv(csvText: string): PaypalCsrParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 1) {
    throw new Error("CSV file is empty.");
  }

  const headerRow = rows[0]!.map((h) => h.trim());
  const colIndex = new Map<string, number>();
  headerRow.forEach((h, i) => {
    colIndex.set(h, i);
  });

  const missing = REQUIRED_HEADERS.filter((h) => !colIndex.has(h));
  if (missing.length > 0) {
    throw new Error(
      `Missing PayPal CSR column(s): ${missing.join(", ")}.`,
    );
  }

  const get = (cells: string[], header: (typeof REQUIRED_HEADERS)[number]) =>
    (cells[colIndex.get(header) ?? -1] ?? "").trim();

  const transactions: PaypalCsrTxn[] = [];
  let ignoredCount = 0;
  let totalGross = 0;
  let totalFee = 0;
  let totalNet = 0;

  for (const cells of rows.slice(1)) {
    const description = get(cells, "Description");
    const currency = get(cells, "Currency").toUpperCase();
    const txId = get(cells, "Transaction ID");
    const date = parsePaypalDate(get(cells, "Date"));
    const grossMinor = parseMoneyToMinorUnits(get(cells, "Gross"), "USD");
    const rawFeeMinor = parseMoneyToMinorUnits(get(cells, "Fee"), "USD") ?? 0;
    const netMinor = parseMoneyToMinorUnits(get(cells, "Net"), "USD");

    const isIncomingUsd =
      currency === "USD" &&
      grossMinor !== null &&
      grossMinor > 0 &&
      description !== "General Hold Release" &&
      Boolean(txId) &&
      Boolean(date);

    if (!isIncomingUsd || grossMinor === null || !date) {
      ignoredCount += 1;
      continue;
    }

    const feeMinor = Math.abs(rawFeeMinor);
    const resolvedNet = netMinor ?? grossMinor - feeMinor;

    transactions.push({
      date,
      description,
      grossMinor,
      feeMinor,
      netMinor: resolvedNet,
      txId,
      email: get(cells, "From Email Address"),
      name: get(cells, "Name"),
      invoiceId: get(cells, "Invoice ID"),
    });

    totalGross += grossMinor;
    totalFee += feeMinor;
    totalNet += resolvedNet;
  }

  return {
    transactions,
    ignoredCount,
    totals: {
      grossMinor: totalGross,
      feeMinor: totalFee,
      netMinor: totalNet,
    },
  };
}

/**
 * Proportionally allocates an integer fee (cents) across one or more payments
 * belonging to the same PayPal transaction. Any rounding remainder goes to the
 * largest payment (tie-broken deterministically by id) so the sum matches exact.
 */
export function allocateFeeProportionally(
  items: Array<{ id: string; amountMinor: number }>,
  totalFeeMinor: number,
  totalGrossMinor: number,
): Array<{ id: string; amountMinor: number; feeMinor: number }> {
  if (items.length === 0) return [];
  if (totalGrossMinor <= 0 || totalFeeMinor <= 0) {
    return items.map((item) => ({ ...item, feeMinor: 0 }));
  }

  const allocated = items.map((item) => ({
    id: item.id,
    amountMinor: item.amountMinor,
    feeMinor: Math.floor((item.amountMinor * totalFeeMinor) / totalGrossMinor),
  }));

  const sumAllocated = allocated.reduce((sum, a) => sum + a.feeMinor, 0);
  const remainder = totalFeeMinor - sumAllocated;
  if (remainder !== 0) {
    allocated.sort((a, b) =>
      b.amountMinor !== a.amountMinor
        ? b.amountMinor - a.amountMinor
        : a.id.localeCompare(b.id),
    );
    allocated[0]!.feeMinor += remainder;
  }

  return allocated;
}
