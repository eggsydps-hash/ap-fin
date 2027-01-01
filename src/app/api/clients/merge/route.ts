import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, jobs } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { mergeClientsSchema } from "@/lib/validation";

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

  const parsed = mergeClientsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid merge request" },
      { status: 400 },
    );
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const { sourceClientId, targetClientId } = parsed.data;
  const db = getDb();

  let result;
  try {
    result = await db.transaction(async (tx) => {
      const [source] = await tx
        .select({ id: clients.id })
        .from(clients)
        .where(eq(clients.id, sourceClientId));
      const [target] = await tx
        .select({ id: clients.id })
        .from(clients)
        .where(eq(clients.id, targetClientId));

      if (!source) {
        return { error: "Source client not found.", status: 404 as const };
      }
      if (!target) {
        return { error: "Target client not found.", status: 404 as const };
      }

      const movedJobs = await tx
        .update(jobs)
        .set({ clientId: targetClientId, updatedAt: new Date() })
        .where(eq(jobs.clientId, sourceClientId))
        .returning({ id: jobs.id });

      await tx.delete(clients).where(eq(clients.id, sourceClientId));

      return {
        ok: true,
        targetClientId,
        removedClientId: sourceClientId,
        movedJobsCount: movedJobs.length,
      };
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to merge clients.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result);
}
