import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { payments } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { updatePaymentSchema } from "@/lib/validation";

const idSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updatePaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment update" },
      { status: 400 },
    );
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const data = parsed.data;
  const patch: Partial<typeof payments.$inferInsert> = {};
  if (data.amountMinor !== undefined) patch.amount = data.amountMinor;
  if (data.feeMinor !== undefined) patch.feeAmount = data.feeMinor;
  if (data.paidAt !== undefined) {
    patch.paidAt = data.paidAt;
    patch.dateEstimated = false;
  }
  if (data.method !== undefined) patch.method = data.method;
  if (data.reference !== undefined) patch.reference = data.reference;
  if (data.note !== undefined) patch.note = data.note;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: "No fields provided to update." },
      { status: 400 },
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(payments)
    .set(patch)
    .where(eq(payments.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  return NextResponse.json({ payment: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const [deleted] = await db
    .delete(payments)
    .where(eq(payments.id, id))
    .returning({ id: payments.id });

  if (!deleted) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id: deleted.id });
}
