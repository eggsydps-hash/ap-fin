import ExcelJS from "exceljs";
import { parseMoneyToMinorUnits } from "@/lib/money";
import {
  autoSuggestMapping,
  isBlankOrSubtotalRow,
  parseFlexibleDate,
  type RawSheetRow,
} from "./normalize";
import type { ParsedSheetData } from "./types";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel body limit is 4.5 MB)

function unwrapCellValue(cellValue: ExcelJS.CellValue): unknown {
  if (cellValue === null || cellValue === undefined) return null;
  if (typeof cellValue === "object") {
    if (cellValue instanceof Date) return cellValue;
    if ("result" in cellValue) return cellValue.result ?? null;
    if ("richText" in cellValue && Array.isArray(cellValue.richText)) {
      return cellValue.richText.map((part) => part.text).join("");
    }
    if ("hyperlink" in cellValue && "text" in cellValue) {
      return String(cellValue.hyperlink || cellValue.text);
    }
    if ("text" in cellValue) return String(cellValue.text);
    if ("error" in cellValue) return null;
  }
  return cellValue;
}

function cellToText(value: unknown, numFmt?: string): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    const d = String(value.getUTCDate()).padStart(2, "0");
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const y = value.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") {
    // Preserve currency symbol hint if present in the cell format
    if (numFmt && (numFmt.includes("đ") || numFmt.includes("₫") || numFmt.includes("VND"))) {
      return `${Math.round(value)} đ`;
    }
    if (numFmt && numFmt.includes("$")) {
      return `$${value}`;
    }
    return String(value);
  }
  return String(value).trim();
}

export async function loadWorkbookFromBuffer(
  buffer: ArrayBuffer,
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

function findHeaderRowIndex(worksheet: ExcelJS.Worksheet): number {
  const maxCheck = Math.min(10, worksheet.rowCount);
  for (let r = 1; r <= maxCheck; r += 1) {
    const row = worksheet.getRow(r);
    let nonEmpty = 0;
    for (let c = 1; c <= Math.min(30, row.cellCount); c += 1) {
      const val = unwrapCellValue(row.getCell(c).value);
      if (val !== null && String(val).trim() !== "") {
        nonEmpty += 1;
      }
    }
    if (nonEmpty >= 2) return r;
  }
  return 1;
}

function extractSheetHeaders(
  worksheet: ExcelJS.Worksheet,
  headerRowIndex: number,
): string[] {
  const row = worksheet.getRow(headerRowIndex);
  const colCount = Math.min(50, Math.max(row.cellCount, worksheet.columnCount));
  const headers: string[] = [];
  for (let c = 1; c <= colCount; c += 1) {
    const val = unwrapCellValue(row.getCell(c).value);
    headers.push(val === null ? "" : String(val).trim());
  }
  // Trim trailing empty headers
  while (headers.length > 0 && headers[headers.length - 1] === "") {
    headers.pop();
  }
  return headers;
}

export function summarizeWorkbookSheets(
  workbook: ExcelJS.Workbook,
): ParsedSheetData[] {
  const result: ParsedSheetData[] = [];

  for (const ws of workbook.worksheets) {
    const headerRowIndex = findHeaderRowIndex(ws);
    const headers = extractSheetHeaders(ws, headerRowIndex);
    const colCount = headers.length;
    const sampleRows: string[][] = [];
    let dataRowCount = 0;

    for (let r = headerRowIndex + 1; r <= ws.rowCount; r += 1) {
      const row = ws.getRow(r);
      const texts: string[] = [];
      for (let c = 1; c <= colCount; c += 1) {
        const cell = row.getCell(c);
        texts.push(cellToText(unwrapCellValue(cell.value), cell.numFmt));
      }
      if (!isBlankOrSubtotalRow(texts).skip) {
        dataRowCount += 1;
        if (sampleRows.length < 5) {
          sampleRows.push(texts);
        }
      }
    }

    result.push({
      name: ws.name,
      rowCount: dataRowCount,
      headers,
      suggestedMapping: autoSuggestMapping(headers),
      headerRowIndex,
      sampleRows,
    });
  }

  return result;
}

export function extractSheetRows(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  headerRowIndex?: number,
): { headers: string[]; rows: RawSheetRow[]; headerRowIndex: number } {
  const ws = workbook.getWorksheet(sheetName);
  if (!ws) {
    throw new Error(`Sheet "${sheetName}" not found.`);
  }

  const resolvedHeaderRow = headerRowIndex ?? findHeaderRowIndex(ws);
  const headers = extractSheetHeaders(ws, resolvedHeaderRow);
  const colCount = headers.length;
  const rows: RawSheetRow[] = [];

  for (let r = resolvedHeaderRow + 1; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const rawValues: unknown[] = [];
    const textValues: string[] = [];
    for (let c = 1; c <= colCount; c += 1) {
      const cell = row.getCell(c);
      const raw = unwrapCellValue(cell.value);
      rawValues.push(raw);
      textValues.push(cellToText(raw, cell.numFmt));
    }
    rows.push({ rowNumber: r, rawValues, textValues });
  }

  return { headers, rows, headerRowIndex: resolvedHeaderRow };
}

/**
 * Optionally builds a map of job CODE -> { paidAt, feeMinor } from a
 * "Paypal" sheet inside the same workbook. For multi-code payouts, records
 * paidAt on every code and leaves feeMinor = 0 to avoid double-counting.
 */
export function extractPaypalLookup(
  workbook: ExcelJS.Workbook,
): Map<string, { paidAt: string; feeMinor: number }> {
  const map = new Map<string, { paidAt: string; feeMinor: number }>();
  const ws = workbook.worksheets.find(
    (s) => s.name.trim().toLowerCase() === "paypal",
  );
  if (!ws) return map;

  // Locate header row containing DATE and CODE
  let headerRow = -1;
  let dateCol = -1;
  let codeCol = -1;
  let totalCol = -1;
  let receivedCol = -1;

  for (let r = 1; r <= Math.min(5, ws.rowCount); r += 1) {
    const row = ws.getRow(r);
    for (let c = 1; c <= Math.min(15, row.cellCount); c += 1) {
      const txt = String(unwrapCellValue(row.getCell(c).value) ?? "")
        .trim()
        .toUpperCase();
      if (txt === "DATE") dateCol = c;
      if (txt === "CODE") codeCol = c;
      if (txt === "TOTAL PRICE" || txt === "TOTAL") totalCol = c;
      if (txt === "RECEIVED") receivedCol = c;
    }
    if (dateCol > 0 && codeCol > 0) {
      headerRow = r;
      break;
    }
  }

  if (headerRow === -1) return map;

  for (let r = headerRow + 1; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const paidAt = parseFlexibleDate(unwrapCellValue(row.getCell(dateCol).value));
    const codeText = String(unwrapCellValue(row.getCell(codeCol).value) ?? "").trim();
    if (!paidAt || !codeText) continue;

    const codes = codeText
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length === 0) continue;

    let feeMinor = 0;
    if (codes.length === 1 && totalCol > 0 && receivedCol > 0) {
      const totalVal = parseMoneyToMinorUnits(
        String(unwrapCellValue(row.getCell(totalCol).value) ?? ""),
        "USD",
      );
      const recvVal = parseMoneyToMinorUnits(
        String(unwrapCellValue(row.getCell(receivedCol).value) ?? ""),
        "USD",
      );
      if (totalVal !== null && recvVal !== null && totalVal >= recvVal) {
        feeMinor = totalVal - recvVal;
      }
    }

    for (const code of codes) {
      if (!map.has(code)) {
        map.set(code, { paidAt, feeMinor });
      }
    }
  }

  return map;
}
