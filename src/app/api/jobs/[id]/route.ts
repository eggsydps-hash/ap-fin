import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { jobs } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { updateJobSchema } from "@/lib/validation";

const idSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  return NextResponse.json({ job });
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
    return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid job update" },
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
  const patch: Partial<typeof jobs.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (data.clientId !== undefined) patch.clientId = data.clientId;
  if (data.code !== undefined) patch.code = data.code;
  if (data.title !== undefined) patch.title = data.title;
  if (data.type !== undefined) patch.type = data.type;
  if (data.amountMinor !== undefined) patch.amount = data.amountMinor;
  if (data.currency !== undefined) patch.currency = data.currency;
  if (data.currency === "VND") {
    patch.fxRateToVnd = 1;
  } else if (data.fxRateToVnd !== undefined) {
    patch.fxRateToVnd = data.fxRateToVnd;
  }
  if (data.jobDate !== undefined) patch.jobDate = data.jobDate;
  if (data.deliveredDate !== undefined) patch.deliveredDate = data.deliveredDate;
  if (data.dueDate !== undefined) patch.dueDate = data.dueDate;
  if (data.workStatus !== undefined) patch.workStatus = data.workStatus;
  if (data.brief !== undefined) patch.brief = data.brief;
  if (data.inputUrl !== undefined) patch.inputUrl = data.inputUrl;
  if (data.outputUrl !== undefined) patch.outputUrl = data.outputUrl;
  if (data.revisions !== undefined) patch.revisions = data.revisions;
  if (data.notes !== undefined) patch.notes = data.notes;

  try {
    const [updated] = await db
      .update(jobs)
      .set(patch)
      .where(eq(jobs.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    return NextResponse.json({ job: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update job.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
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
    return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const [deleted] = await db
    .delete(jobs)
    .where(eq(jobs.id, id))
    .returning({ id: jobs.id });

  if (!deleted) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id: deleted.id });
}
