import { NextResponse, type NextRequest } from "next/server";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { pickClientColor } from "@/lib/colors";
import { cleanClientDisplayName, normalizeClientName } from "@/lib/import/normalize";
import { getClientsWithStats } from "@/lib/queries";
import { createClientSchema } from "@/lib/validation";

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getClientsWithStats();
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

  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid client payload" },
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
  const displayName = cleanClientDisplayName(data.name);
  const nameNormalized = normalizeClientName(data.name);

  const [existing] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.nameNormalized, nameNormalized));
  if (existing) {
    return NextResponse.json(
      { error: `A client named "${displayName}" already exists.` },
      { status: 409 },
    );
  }

  const [totalClients] = await db.select({ value: count() }).from(clients);
  const color = data.color ?? pickClientColor(Number(totalClients?.value ?? 0));

  const [created] = await db
    .insert(clients)
    .values({
      name: displayName,
      nameNormalized,
      color,
      contact: data.contact,
      socialUrl: data.socialUrl,
      source: data.source,
      notes: data.notes,
    })
    .returning();

  return NextResponse.json({ client: created }, { status: 201 });
}
