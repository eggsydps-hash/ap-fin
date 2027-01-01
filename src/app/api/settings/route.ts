import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getWorkspaceSettings } from "@/lib/queries";
import { updateSettingsSchema } from "@/lib/validation";

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const current = await getWorkspaceSettings();
  return NextResponse.json({ settings: current });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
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

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings payload" },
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
  const current = await getWorkspaceSettings();
  const nextValues = {
    id: 1,
    workspaceName: parsed.data.workspaceName ?? current.workspaceName,
    baseCurrency: parsed.data.baseCurrency ?? current.baseCurrency,
    defaultPaymentTermsDays:
      parsed.data.defaultPaymentTermsDays ?? current.defaultPaymentTermsDays,
    defaultUsdRate: parsed.data.defaultUsdRate ?? current.defaultUsdRate,
    updatedAt: new Date(),
  };

  const [existing] = await db
    .select({ id: settings.id })
    .from(settings)
    .where(eq(settings.id, 1));

  if (existing) {
    const [updated] = await db
      .update(settings)
      .set(nextValues)
      .where(eq(settings.id, 1))
      .returning();
    return NextResponse.json({ settings: updated });
  }

  const [created] = await db.insert(settings).values(nextValues).returning();
  return NextResponse.json({ settings: created });
}
