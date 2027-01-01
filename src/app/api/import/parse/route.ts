import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import {
  MAX_UPLOAD_BYTES,
  loadWorkbookFromBuffer,
  summarizeWorkbookSheets,
} from "@/lib/import/excel";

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
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing .xlsx file" }, { status: 400 });
  }

  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return NextResponse.json(
      { error: "Only .xlsx files are supported." },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 10 MB." },
      { status: 400 },
    );
  }

  try {
    const buffer = await file.arrayBuffer();
    const workbook = await loadWorkbookFromBuffer(buffer);
    const sheets = summarizeWorkbookSheets(workbook);
    const hasPaypalSheet = sheets.some(
      (s) => s.name.trim().toLowerCase() === "paypal",
    );

    return NextResponse.json({
      filename: file.name,
      hasPaypalSheet,
      sheets,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not read workbook. Ensure it is a valid .xlsx file." },
      { status: 400 },
    );
  }
}
