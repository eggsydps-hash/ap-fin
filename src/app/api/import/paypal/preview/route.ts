import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { payments } from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  MAX_CSV_UPLOAD_BYTES,
  parsePaypalCsrCsv,
  type PaypalCsrTxn,
} from "@/lib/import/paypal-csr";

export interface MatchedPaypalTxn extends PaypalCsrTxn {
  dbPaymentCount: number;
  dbGrossMinor: number;
  dbFeeMinor: number;
  dbDates: string[];
  needsUpdate: boolean;
}

export interface MismatchedPaypalTxn extends PaypalCsrTxn {
  dbPaymentCount: number;
  dbGrossMinor: number;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing .csv file" }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return NextResponse.json(
      { error: "Only .csv files are supported." },
      { status: 400 },
    );
  }
  if (file.size === 0 || file.size > MAX_CSV_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 4 MB." },
      { status: 400 },
    );
  }

  let parsed;
  try {
    const text = await file.text();
    parsed = parsePaypalCsrCsv(text);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not parse PayPal CSV file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({
      filename: file.name,
      dbConfigured: false,
      totals: parsed.totals,
      ignoredCount: parsed.ignoredCount,
      matched: [],
      amountMismatches: [],
      unmatched: parsed.transactions,
    });
  }

  const db = getDb();
  const dbPayments = await db
    .select({
      id: payments.id,
      amount: payments.amount,
      feeAmount: payments.feeAmount,
      paidAt: payments.paidAt,
      reference: payments.reference,
      dateEstimated: payments.dateEstimated,
    })
    .from(payments);

  const byRef = new Map<string, typeof dbPayments>();
  for (const p of dbPayments) {
    const ref = (p.reference ?? "").trim();
    if (!ref) continue;
    const list = byRef.get(ref) ?? [];
    list.push(p);
    byRef.set(ref, list);
  }

  const matched: MatchedPaypalTxn[] = [];
  const amountMismatches: MismatchedPaypalTxn[] = [];
  const unmatched: PaypalCsrTxn[] = [];

  for (const txn of parsed.transactions) {
    const rows = byRef.get(txn.txId);
    if (!rows || rows.length === 0) {
      unmatched.push(txn);
      continue;
    }

    const dbGrossMinor = rows.reduce((s, r) => s + r.amount, 0);
    if (dbGrossMinor !== txn.grossMinor) {
      amountMismatches.push({
        ...txn,
        dbPaymentCount: rows.length,
        dbGrossMinor,
      });
      continue;
    }

    const dbFeeMinor = rows.reduce((s, r) => s + r.feeAmount, 0);
    const dbDates = Array.from(new Set(rows.map((r) => r.paidAt))).sort();
    const needsUpdate =
      dbFeeMinor !== txn.feeMinor ||
      rows.some((r) => r.paidAt !== txn.date || r.dateEstimated);

    matched.push({
      ...txn,
      dbPaymentCount: rows.length,
      dbGrossMinor,
      dbFeeMinor,
      dbDates,
      needsUpdate,
    });
  }

  return NextResponse.json({
    filename: file.name,
    dbConfigured: true,
    totals: parsed.totals,
    ignoredCount: parsed.ignoredCount,
    matched,
    amountMismatches,
    unmatched,
  });
}
