import { NextResponse, type NextRequest } from "next/server";
import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { clients, jobs } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { cleanClientDisplayName, normalizeClientName } from "@/lib/import/normalize";
import { updateClientSchema } from "@/lib/validation";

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
    return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const [client] = await db.select().from(clients).where(eq(clients.id, id));
  if (!client) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }
  return NextResponse.json({ client });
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
    return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid client update" },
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
  const patch: Partial<typeof clients.$inferInsert> = {};

  if (data.name !== undefined) {
    const displayName = cleanClientDisplayName(data.name);
    const nameNormalized = normalizeClientName(data.name);
    const [dup] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(
        and(eq(clients.nameNormalized, nameNormalized), ne(clients.id, id)),
      );
    if (dup) {
      return NextResponse.json(
        { error: `Another client named "${displayName}" already exists.` },
        { status: 409 },
      );
    }
    patch.name = displayName;
    patch.nameNormalized = nameNormalized;
  }
  if (data.contact !== undefined) patch.contact = data.contact;
  if (data.socialUrl !== undefined) patch.socialUrl = data.socialUrl;
  if (data.source !== undefined) patch.source = data.source;
  if (data.notes !== undefined) patch.notes = data.notes;
  if (data.color !== undefined) patch.color = data.color;

  const [updated] = await db
    .update(clients)
    .set(patch)
    .where(eq(clients.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }
  return NextResponse.json({ client: updated });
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
    return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 500 },
    );
  }

  const db = getDb();
  const [jobCountRow] = await db
    .select({ value: count() })
    .from(jobs)
    .where(eq(jobs.clientId, id));

  if (Number(jobCountRow?.value ?? 0) > 0) {
    return NextResponse.json(
      { error: "Cannot delete a client with existing jobs." },
      { status: 409 },
    );
  }

  const [deleted] = await db
    .delete(clients)
    .where(eq(clients.id, id))
    .returning({ id: clients.id });

  if (!deleted) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id: deleted.id });
}
