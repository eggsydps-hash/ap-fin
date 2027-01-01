import { NextResponse } from "next/server";
import { desc, eq, gt, and, count } from "drizzle-orm";
import { getDb } from "@/db";
import { importBatches, jobs } from "@/db/schema";
import { getSession } from "@/lib/auth";

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ batches: [], dbConfigured: false });
  }

  const db = getDb();
  const batches = await db
    .select()
    .from(importBatches)
    .orderBy(desc(importBatches.importedAt))
    .limit(10);

  const enriched = await Promise.all(
    batches.map(async (batch) => {
      if (batch.status !== "completed") {
        return { ...batch, editedJobCount: 0 };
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
      return {
        ...batch,
        editedJobCount: Number(edited?.value ?? 0),
      };
    }),
  );

  return NextResponse.json({ batches: enriched, dbConfigured: true });
}
