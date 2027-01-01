import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { clients, jobs } from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  MAX_UPLOAD_BYTES,
  extractPaypalLookup,
  extractSheetRows,
  loadWorkbookFromBuffer,
} from "@/lib/import/excel";
import { buildImportPreview } from "@/lib/import/normalize";
import {
  columnMappingSchema,
  commitDefaultsSchema,
} from "@/lib/import/types";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  const sheetName = formData.get("sheetName");
  const mappingRaw = formData.get("mapping");
  const defaultsRaw = formData.get("defaults");
  const usePaypalSheet = formData.get("usePaypalSheet") !== "false";

  if (!(file instanceof File) || typeof sheetName !== "string" || !sheetName) {
    return NextResponse.json(
      { error: "Missing file or sheet name." },
      { status: 400 },
    );
  }
  if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Invalid file type or size (max 10 MB .xlsx)." },
      { status: 400 },
    );
  }

  let parsedMapping;
  let parsedDefaults;
  try {
    parsedMapping = columnMappingSchema.safeParse(
      JSON.parse(String(mappingRaw ?? "{}")),
    );
    parsedDefaults = commitDefaultsSchema.safeParse(
      JSON.parse(String(defaultsRaw ?? "{}")),
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid mapping or defaults JSON." },
      { status: 400 },
    );
  }

  if (!parsedMapping.success || !parsedDefaults.success) {
    return NextResponse.json(
      { error: "Invalid mapping or defaults schema." },
      { status: 400 },
    );
  }

  try {
    const buffer = await file.arrayBuffer();
    const workbook = await loadWorkbookFromBuffer(buffer);
    const { rows } = extractSheetRows(workbook, sheetName);
    const paypalLookup = usePaypalSheet ? extractPaypalLookup(workbook) : undefined;

    let existingClientNames: string[] = [];
    const existingHashes = new Set<string>();
    const existingCodes = new Set<string>();
    let dbConfigured = true;

    if (process.env.DATABASE_URL) {
      const db = getDb();
      const [dbClients, dbJobs] = await Promise.all([
        db.select({ name: clients.name }).from(clients),
        db
          .select({ sourceRowHash: jobs.sourceRowHash, code: jobs.code })
          .from(jobs),
      ]);
      existingClientNames = dbClients.map((c) => c.name);
      for (const j of dbJobs) {
        if (j.sourceRowHash) existingHashes.add(j.sourceRowHash);
        if (j.code) existingCodes.add(j.code.trim().toUpperCase());
      }
    } else {
      dbConfigured = false;
    }

    const preview = buildImportPreview({
      rows,
      mapping: parsedMapping.data,
      defaults: parsedDefaults.data,
      paypalLookup,
      existingClientNames,
    });

    const duplicateCount = preview.validRows.filter(
      (r) =>
        existingHashes.has(r.sourceRowHash) ||
        (r.code ? existingCodes.has(r.code.trim().toUpperCase()) : false),
    ).length;

    return NextResponse.json({
      ...preview,
      duplicateCount,
      dbConfigured,
      paypalMatchedCount: preview.validRows.filter(
        (r) => r.isPaid && !r.paidDateEstimated && r.code && paypalLookup?.has(r.code.toUpperCase()),
      ).length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to preview workbook.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
