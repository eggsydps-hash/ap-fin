import { NextResponse, type NextRequest } from "next/server";
import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { importBatches, jobs, payments } from "@/db/schema";
import { getSession } from "@/lib/auth";

const undoSchema = z.object({
  batchId: z.string().uuid(),
  confirmEdited: z.boolean().default(false),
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

  const parsed = undoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid batchId" }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const { batchId, confirmEdited } = parsed.data;

  try {
    const [batch] = await db
      .select()
      .from(importBatches)
      .where(eq(importBatches.id, batchId));

    if (!batch || batch.status !== "completed") {
      return NextResponse.json(
        { error: "Import batch not found or already undone." },
        { status: 404 },
      );
    }

    const [edited] = await db
      .select({ value: count() })
      .from(jobs)
      .where(
        and(
          eq(jobs.importBatchId, batch.id),
          gt(jobs.updatedAt, batch.importedAt),
        ),
      );
    const editedCount = Number(edited?.value ?? 0);

    if (editedCount > 0 && !confirmEdited) {
      return NextResponse.json(
        {
          error: `${editedCount} job(s) in this batch were edited after import. Confirm undo to proceed.`,
          requiresConfirmation: true,
          editedCount,
        },
        { status: 409 },
      );
    }

    await db.transaction(async (tx) => {
      await tx.delete(payments).where(eq(payments.importBatchId, batch.id));
      await tx.delete(jobs).where(eq(jobs.importBatchId, batch.id));
      await tx
        .update(importBatches)
        .set({ status: "undone" })
        .where(eq(importBatches.id, batch.id));
    });

    return NextResponse.json({ ok: true, batchId: batch.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to undo import batch.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
