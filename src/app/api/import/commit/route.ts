import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { clients, importBatches, jobs, payments } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { pickClientColor } from "@/lib/colors";
import { previewRowSchema } from "@/lib/import/types";

const commitRequestSchema = z.object({
  filename: z.string().min(1).max(300),
  rowsTotal: z.number().int().min(0),
  rowsSkipped: z.number().int().min(0),
  rows: z.array(previewRowSchema).min(1).max(5000),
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

  const parsed = commitRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid import payload" },
      { status: 400 },
    );
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured yet." },
      { status: 500 },
    );
  }

  const db = getDb();
  const { filename, rows, rowsTotal, rowsSkipped } = parsed.data;

  try {
    const result = await db.transaction(async (tx) => {
      const existingClients = await tx
        .select({ id: clients.id, nameNormalized: clients.nameNormalized })
        .from(clients);
      const clientIdByNorm = new Map<string, string>();
      for (const c of existingClients) {
        clientIdByNorm.set(c.nameNormalized, c.id);
      }

      const existingJobs = await tx
        .select({ code: jobs.code, sourceRowHash: jobs.sourceRowHash })
        .from(jobs);
      const existingHashes = new Set<string>();
      const existingCodes = new Set<string>();
      for (const j of existingJobs) {
        if (j.sourceRowHash) existingHashes.add(j.sourceRowHash);
        if (j.code) existingCodes.add(j.code.trim().toUpperCase());
      }

      const [batch] = await tx
        .insert(importBatches)
        .values({
          filename,
          rowsTotal,
          rowsImported: 0,
          rowsSkipped,
          status: "completed",
        })
        .returning();

      if (!batch) {
        throw new Error("Failed to create import batch.");
      }

      let importedCount = 0;
      let duplicateCount = 0;
      let paymentCount = 0;
      let clientColorIndex = existingClients.length;

      for (const row of rows) {
        const upperCode = row.code ? row.code.trim().toUpperCase() : null;
        if (
          existingHashes.has(row.sourceRowHash) ||
          (upperCode && existingCodes.has(upperCode))
        ) {
          duplicateCount += 1;
          continue;
        }

        let clientId = clientIdByNorm.get(row.clientNameNormalized);
        if (!clientId) {
          const [createdClient] = await tx
            .insert(clients)
            .values({
              name: row.clientName,
              nameNormalized: row.clientNameNormalized,
              color: pickClientColor(clientColorIndex),
            })
            .onConflictDoNothing()
            .returning({ id: clients.id });

          if (createdClient) {
            clientId = createdClient.id;
            clientColorIndex += 1;
            clientIdByNorm.set(row.clientNameNormalized, clientId);
          } else {
            const [refreshed] = await tx
              .select({ id: clients.id })
              .from(clients)
              .where(eq(clients.nameNormalized, row.clientNameNormalized));
            if (!refreshed) {
              throw new Error(`Could not resolve client "${row.clientName}".`);
            }
            clientId = refreshed.id;
            clientIdByNorm.set(row.clientNameNormalized, clientId);
          }
        }

        const [createdJob] = await tx
          .insert(jobs)
          .values({
            code: row.code,
            clientId,
            title: row.title,
            type: row.type,
            amount: row.amountMinor,
            currency: row.currency,
            fxRateToVnd: row.fxRateToVnd,
            jobDate: row.jobDate,
            deliveredDate: row.workStatus === "delivered" ? row.jobDate : null,
            dueDate: row.dueDate,
            workStatus: row.workStatus,
            brief: row.brief,
            inputUrl: row.inputUrl,
            outputUrl: row.outputUrl,
            revisions: row.revisions,
            notes: row.notes,
            importBatchId: batch.id,
            sourceRowHash: row.sourceRowHash,
          })
          .returning({ id: jobs.id });

        if (!createdJob) {
          throw new Error(`Failed to insert job at row ${row.rowNumber}.`);
        }

        existingHashes.add(row.sourceRowHash);
        if (upperCode) existingCodes.add(upperCode);
        importedCount += 1;

        if (row.isPaid && row.paidAt) {
          await tx.insert(payments).values({
            jobId: createdJob.id,
            amount: row.amountMinor,
            feeAmount: row.feeMinor,
            paidAt: row.paidAt,
            fxRateToVnd: row.fxRateToVnd,
            method: row.invoiceRef ? "PayPal" : "Import",
            reference: row.invoiceRef,
            dateEstimated: row.paidDateEstimated,
            importBatchId: batch.id,
          });
          paymentCount += 1;
        }
      }

      const [updatedBatch] = await tx
        .update(importBatches)
        .set({
          rowsImported: importedCount,
          rowsSkipped: rowsSkipped + duplicateCount,
        })
        .where(eq(importBatches.id, batch.id))
        .returning();

      return {
        batch: updatedBatch ?? batch,
        importedCount,
        duplicateCount,
        paymentCount,
      };
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Database import failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
