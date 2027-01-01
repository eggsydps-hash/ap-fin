import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { payments } from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  allocateFeeProportionally,
  paypalCsrTxnSchema,
} from "@/lib/import/paypal-csr";

const commitSchema = z.object({
  transactions: z.array(paypalCsrTxnSchema).min(1).max(2000),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = commitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid PayPal payload" },
      { status: 400 },
    );
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const { transactions } = parsed.data;

  try {
    const result = await db.transaction(async (tx) => {
      const dbPayments = await tx
        .select({
          id: payments.id,
          amount: payments.amount,
          reference: payments.reference,
        })
        .from(payments);

      const byRef = new Map<string, Array<{ id: string; amountMinor: number }>>();
      for (const p of dbPayments) {
        const ref = (p.reference ?? "").trim();
        if (!ref) continue;
        const list = byRef.get(ref) ?? [];
        list.push({ id: p.id, amountMinor: p.amount });
        byRef.set(ref, list);
      }

      let updatedTransactions = 0;
      let updatedPayments = 0;
      let skippedCount = 0;

      for (const txn of transactions) {
        const matched = byRef.get(txn.txId);
        if (!matched || matched.length === 0) {
          skippedCount += 1;
          continue;
        }
        const grossSum = matched.reduce((s, r) => s + r.amountMinor, 0);
        if (grossSum !== txn.grossMinor) {
          skippedCount += 1;
          continue;
        }

        const allocated = allocateFeeProportionally(
          matched,
          txn.feeMinor,
          txn.grossMinor,
        );
        const noteVal = txn.invoiceId
          ? `PayPal Invoice #${txn.invoiceId}`
          : undefined;

        for (const item of allocated) {
          await tx
            .update(payments)
            .set({
              paidAt: txn.date,
              feeAmount: item.feeMinor,
              method: "PayPal",
              dateEstimated: false,
              ...(noteVal ? { note: noteVal } : {}),
            })
            .where(eq(payments.id, item.id));
          updatedPayments += 1;
        }
        updatedTransactions += 1;
      }

      return { updatedTransactions, updatedPayments, skippedCount };
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to apply PayPal updates.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
