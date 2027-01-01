import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, jobs } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { addDays } from "@/lib/dates";
import { getJobsWithBalances, getWorkspaceSettings } from "@/lib/queries";
import { createJobSchema } from "@/lib/validation";

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getJobsWithBalances();
  return NextResponse.json(data);
}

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

  const parsed = createJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid job payload" },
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
  const workspaceSettings = await getWorkspaceSettings();

  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.id, data.clientId));
  if (!client) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const dueDate =
    data.dueDate ?? addDays(data.jobDate, workspaceSettings.defaultPaymentTermsDays);
  const fxRateToVnd = data.currency === "VND" ? 1 : data.fxRateToVnd;

  try {
    const [created] = await db
      .insert(jobs)
      .values({
        code: data.code,
        clientId: data.clientId,
        title: data.title,
        type: data.type,
        amount: data.amountMinor,
        currency: data.currency,
        fxRateToVnd,
        jobDate: data.jobDate,
        deliveredDate:
          data.deliveredDate ?? (data.workStatus === "delivered" ? data.jobDate : null),
        dueDate,
        workStatus: data.workStatus,
        brief: data.brief,
        inputUrl: data.inputUrl,
        outputUrl: data.outputUrl,
        revisions: data.revisions,
        notes: data.notes,
      })
      .returning();

    return NextResponse.json({ job: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create job.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
