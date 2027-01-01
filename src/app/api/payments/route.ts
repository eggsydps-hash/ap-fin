import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { jobs, payments } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { createPaymentSchema } from "@/lib/validation";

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

  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment payload" },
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
  const data = parsed.data;

  const [job] = await db
    .select({
      id: jobs.id,
      currency: jobs.currency,
      fxRateToVnd: jobs.fxRateToVnd,
    })
    .from(jobs)
    .where(eq(jobs.id, data.jobId));

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const fxRateToVnd =
    job.currency === "VND" ? 1 : (data.fxRateToVnd ?? job.fxRateToVnd);

  const [created] = await db
    .insert(payments)
    .values({
      jobId: job.id,
      amount: data.amountMinor,
      feeAmount: data.feeMinor,
      paidAt: data.paidAt,
      fxRateToVnd,
      method: data.method,
      reference: data.reference,
      note: data.note,
      dateEstimated: false,
    })
    .returning();

  return NextResponse.json({ payment: created }, { status: 201 });
}
