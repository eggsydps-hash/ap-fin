import crypto from "node:crypto";
import type { Currency, JobType, WorkStatus } from "@/db/schema";
import { addDays, getTodayIsoDate } from "@/lib/dates";
import { parseMoneyToMinorUnits } from "@/lib/money";
import type {
  ColumnMapping,
  CommitDefaults,
  ImportField,
  ImportPreviewResult,
  ImportTotalsByCurrency,
  NearDuplicateFlag,
  NormalizedImportRow,
  RowError,
  SkippedRow,
} from "./types";

const SUBTOTAL_KEYWORDS = [
  "total",
  "subtotal",
  "sub-total",
  "grand total",
  "sum",
  "tổng",
  "tổng cộng",
  "all",
];

const HEADER_PATTERNS: Record<ImportField, RegExp[]> = {
  jobDate: [/^(job\s*)?date$/i, /^ngày(\s+làm|\s+nhận)?$/i],
  code: [/^code$/i, /^job\s*code$/i, /^mã(\s+job)?$/i, /^id$/i],
  client: [/^client(\s*name)?$/i, /^customer$/i, /^khách(\s+hàng)?$/i],
  title: [/^project$/i, /^title$/i, /^name$/i, /^dự\s+án$/i, /^tên\s+job$/i],
  type: [/^category$/i, /^type$/i, /^package$/i, /^loại$/i, /^hạng\s+mục$/i],
  amount: [
    /^price$/i,
    /^amount$/i,
    /^total(\s*price)?$/i,
    /^value$/i,
    /^giá$/i,
    /^thành\s+tiền$/i,
    /^số\s+tiền$/i,
  ],
  extra: [/^extra$/i, /^add-?on$/i, /^phụ\s+phí$/i, /^phát\s+sinh$/i],
  discount: [/^discount$/i, /^giảm\s+giá$/i, /^chiết\s+khấu$/i],
  currency: [/^currency$/i, /^tiền\s+tệ$/i, /^đơn\s+vị$/i],
  dueDate: [/^deadline$/i, /^due(\s*date)?$/i, /^hạn(\s+chót)?$/i],
  workStatus: [/^status$/i, /^work\s*status$/i, /^trạng\s+thái$/i],
  paymentStatus: [
    /^payment(\s*status)?$/i,
    /^paid\??$/i,
    /^thanh\s+toán$/i,
    /^tình\s+trạng\s+tt$/i,
  ],
  paidAt: [/^paid\s*(at|date)$/i, /^payment\s*date$/i, /^ngày\s+thanh\s+toán$/i],
  invoiceRef: [
    /^invoice(\s*id|\s*#)?$/i,
    /^ref(erence)?$/i,
    /^transaction(\s*id)?$/i,
    /^hóa\s+đơn$/i,
    /^mã\s+giao\s+dịch$/i,
  ],
  brief: [/^brief$/i, /^description$/i, /^mô\s+tả$/i],
  inputUrl: [/^input$/i, /^footage$/i, /^source$/i],
  outputUrl: [/^output$/i, /^deliver(y|able)$/i, /^link\s+trả$/i],
  revisions: [/^revisions?$/i, /^revs?$/i, /^số\s+lần\s+sửa$/i],
  notes: [/^notes?$/i, /^ghi\s+chú$/i, /^remark$/i],
};

export function normalizeClientName(raw: string): string {
  return raw.trim().replaceAll(/\s+/g, " ").toLowerCase();
}

export function cleanClientDisplayName(raw: string): string {
  return raw.trim().replaceAll(/\s+/g, " ");
}

export function autoSuggestMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const usedCols = new Set<number>();

  for (const [field, patterns] of Object.entries(HEADER_PATTERNS) as Array<
    [ImportField, RegExp[]]
  >) {
    for (let i = 0; i < headers.length; i += 1) {
      if (usedCols.has(i)) continue;
      const header = (headers[i] ?? "").trim();
      if (!header) continue;
      if (patterns.some((re) => re.test(header))) {
        mapping[field] = i;
        usedCols.add(i);
        break;
      }
    }
  }
  return mapping;
}

/**
 * Converts Date objects, Excel serial numbers, dd/mm/yyyy, dd-mm-yyyy,
 * or yyyy-mm-dd strings into an ISO YYYY-MM-DD calendar date.
 */
export function parseFlexibleDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    // Excel 1900 date system serial number (reasonable range ~1980..2100).
    if (value >= 29221 && value <= 73050) {
      const wholeDays = Math.floor(value);
      const ms = Date.UTC(1899, 11, 30) + wholeDays * 86_400_000;
      const d = new Date(ms);
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, "0");
      const day = String(d.getUTCDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    return null;
  }

  const text = String(value).trim();
  if (!text) return null;

  // Numeric string Excel serial
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    return parseFlexibleDate(Number(text));
  }

  // YYYY-MM-DD (optionally with time)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (isoMatch) {
    return validateCalendarDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
  }

  // dd/mm/yyyy or dd-mm-yyyy or dd.mm.yyyy (Vietnamese default order)
  const dmyMatch = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(text);
  if (dmyMatch) {
    return validateCalendarDate(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]),
      Number(dmyMatch[1]),
    );
  }

  return null;
}

function validateCalendarDate(
  year: number,
  month: number,
  day: number,
): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isBlankOrSubtotalRow(rawCells: string[]): {
  skip: boolean;
  reason: string;
} {
  const nonEmpty = rawCells.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) {
    return { skip: true, reason: "Blank row" };
  }

  // Checkbox-only trailing rows (like Google Sheets FALSE/TRUE padding)
  if (nonEmpty.every((c) => /^(true|false)$/i.test(c))) {
    return { skip: true, reason: "Empty checkbox row" };
  }

  const first = (nonEmpty[0] ?? "").toLowerCase();
  const second = (nonEmpty[1] ?? "").toLowerCase();
  for (const kw of SUBTOTAL_KEYWORDS) {
    if (first === kw || first.startsWith(`${kw} `) || first.startsWith(`${kw}:`)) {
      return { skip: true, reason: `Subtotal/summary row ("${nonEmpty[0]}")` };
    }
    if (
      nonEmpty.length <= 3 &&
      (second === kw || second.startsWith(`${kw} `))
    ) {
      return { skip: true, reason: `Subtotal/summary row ("${nonEmpty[1]}")` };
    }
  }

  return { skip: false, reason: "" };
}

export function isPaidMarker(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return false;
  return [
    "paid",
    "done",
    "yes",
    "true",
    "1",
    "x",
    "✓",
    "đã thanh toán",
    "đã trả",
    "hoàn tất",
  ].includes(normalized);
}

export function normalizeWorkStatus(
  raw: string,
  fallback: WorkStatus,
): WorkStatus {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return fallback;
  if (
    ["done", "delivered", "complete", "completed", "hoàn thành"].includes(
      normalized,
    )
  ) {
    return "delivered";
  }
  if (["cancelled", "canceled", "cancel", "hủy", "huỷ"].includes(normalized)) {
    return "cancelled";
  }
  if (["in progress", "in_progress", "pending", "doing", "wip"].includes(normalized)) {
    return "in_progress";
  }
  return fallback;
}

export function normalizeJobType(raw: string): JobType {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return "Custom";
  if (normalized === "basic") return "Basic";
  if (normalized === "standard") return "Standard";
  if (normalized === "premium") return "Premium";
  if (normalized === "custom") return "Custom";
  if (normalized === "event") return "Event";
  return "Other";
}

export function detectCurrency(rawCell: string, fallback: Currency): Currency {
  const text = rawCell.trim().toUpperCase();
  if (text.includes("VND") || rawCell.includes("đ") || rawCell.includes("₫")) {
    return "VND";
  }
  if (text.includes("USD") || rawCell.includes("$")) {
    return "USD";
  }
  return fallback;
}

export function computeSourceRowHash(params: {
  code: string | null;
  clientNameNormalized: string;
  jobDate: string;
  title: string;
  amountMinor: number;
  currency: Currency;
}): string {
  const codePart = params.code ? params.code.trim().toUpperCase() : "";
  const key = `row:${codePart}|${params.clientNameNormalized}|${params.jobDate}|${params.title.trim().toLowerCase()}|${params.currency}|${params.amountMinor}`;
  return crypto.createHash("sha256").update(key).digest("hex");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0] ?? 0;
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(
        (dp[j] ?? 0) + 1,
        (dp[j - 1] ?? 0) + 1,
        prev + cost,
      );
      prev = temp;
    }
  }
  return dp[n] ?? 0;
}

export function findNearDuplicateClients(
  displayNames: string[],
): NearDuplicateFlag[] {
  const uniqueByNorm = new Map<string, string>();
  for (const name of displayNames) {
    const norm = normalizeClientName(name);
    if (norm && !uniqueByNorm.has(norm)) {
      uniqueByNorm.set(norm, cleanClientDisplayName(name));
    }
  }

  const entries = Array.from(uniqueByNorm.entries());
  const flags: NearDuplicateFlag[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const [normA, dispA] = entries[i]!;
      const [normB, dispB] = entries[j]!;
      if (normA === normB) continue;

      const shorter = normA.length <= normB.length ? normA : normB;
      const longer = normA.length <= normB.length ? normB : normA;
      if (shorter.length >= 4 && longer.startsWith(shorter)) {
        flags.push({ a: dispA, b: dispB, reason: "Prefix match" });
        continue;
      }

      if (Math.min(normA.length, normB.length) >= 4) {
        const dist = levenshtein(normA, normB);
        if (dist <= 2) {
          flags.push({ a: dispA, b: dispB, reason: `Similar spelling (edit distance ${dist})` });
        }
      }
    }
  }
  return flags;
}

export interface RawSheetRow {
  rowNumber: number;
  rawValues: unknown[];
  textValues: string[];
}

export function buildImportPreview(params: {
  rows: RawSheetRow[];
  mapping: ColumnMapping;
  defaults: CommitDefaults;
  paypalLookup?: Map<string, { paidAt: string; feeMinor: number }>;
  existingClientNames?: string[];
}): ImportPreviewResult {
  const { rows, mapping, defaults, paypalLookup, existingClientNames = [] } = params;

  const validRows: NormalizedImportRow[] = [];
  const skippedRows: SkippedRow[] = [];
  const errors: RowError[] = [];
  let missingPaidDateCount = 0;

  const totals: ImportTotalsByCurrency = {
    USD: { billedMinor: 0, paidMinor: 0, unpaidMinor: 0, count: 0 },
    VND: { billedMinor: 0, paidMinor: 0, unpaidMinor: 0, count: 0 },
  };

  const todayIso = getTodayIsoDate();

  const getText = (row: RawSheetRow, field: ImportField): string => {
    const idx = mapping[field];
    if (idx === null || idx === undefined) return "";
    return (row.textValues[idx] ?? "").trim();
  };

  const getRaw = (row: RawSheetRow, field: ImportField): unknown => {
    const idx = mapping[field];
    if (idx === null || idx === undefined) return null;
    return row.rawValues[idx] ?? null;
  };

  for (const row of rows) {
    const skipCheck = isBlankOrSubtotalRow(row.textValues);
    if (skipCheck.skip) {
      skippedRows.push({
        rowNumber: row.rowNumber,
        reason: skipCheck.reason,
        sample: row.textValues.filter(Boolean).slice(0, 3).join(" | ").slice(0, 80),
      });
      continue;
    }

    const warnings: string[] = [];

    // Job Date
    const jobDate = parseFlexibleDate(getRaw(row, "jobDate"));
    if (!jobDate) {
      errors.push({
        rowNumber: row.rowNumber,
        field: "jobDate",
        message: `Invalid or missing date: "${getText(row, "jobDate")}"`,
      });
      continue;
    }

    // Client
    const rawClient = getText(row, "client");
    if (!rawClient) {
      errors.push({
        rowNumber: row.rowNumber,
        field: "client",
        message: "Missing client name",
      });
      continue;
    }
    const clientName = cleanClientDisplayName(rawClient);
    const clientNameNormalized = normalizeClientName(rawClient);

    // Currency
    const currencyRaw = getText(row, "currency");
    const priceRaw = getText(row, "amount");
    const currency = detectCurrency(
      currencyRaw || priceRaw,
      defaults.defaultCurrency,
    );

    // Amount (+ extra - discount)
    const baseAmount = parseMoneyToMinorUnits(priceRaw, currency);
    if (baseAmount === null || baseAmount < 0) {
      errors.push({
        rowNumber: row.rowNumber,
        field: "amount",
        message: `Invalid price/amount: "${priceRaw}"`,
      });
      continue;
    }
    const extraRaw = getText(row, "extra");
    const extraMinor = extraRaw
      ? (parseMoneyToMinorUnits(extraRaw, currency) ?? 0)
      : 0;
    const discountRaw = getText(row, "discount");
    const discountMinor = discountRaw
      ? (parseMoneyToMinorUnits(discountRaw, currency) ?? 0)
      : 0;
    const amountMinor = Math.max(0, baseAmount + extraMinor - discountMinor);

    const codeRaw = getText(row, "code");
    const code = codeRaw ? codeRaw.trim() : null;

    const titleRaw = getText(row, "title");
    const title = titleRaw || code || `${clientName} job`;

    const type = normalizeJobType(getText(row, "type"));

    // Due date (deadline)
    const rawDue = getRaw(row, "dueDate");
    const parsedDue = parseFlexibleDate(rawDue);
    const dueDate = parsedDue ?? addDays(jobDate, defaults.defaultPaymentTermsDays);
    if (rawDue && !parsedDue && getText(row, "dueDate")) {
      warnings.push(
        `Non-date deadline "${getText(row, "dueDate")}" ignored; defaulted to +${defaults.defaultPaymentTermsDays}d`,
      );
    }

    const workStatus = normalizeWorkStatus(
      getText(row, "workStatus"),
      defaults.defaultWorkStatus,
    );

    const paymentMarker = getText(row, "paymentStatus");
    const isPaid = defaults.defaultMarkPaid || isPaidMarker(paymentMarker);

    let paidAt: string | null = null;
    let paidDateEstimated = false;
    let feeMinor = 0;

    if (isPaid) {
      const explicitPaidAt = parseFlexibleDate(getRaw(row, "paidAt"));
      const paypalMatch = code ? paypalLookup?.get(code.toUpperCase()) : undefined;

      if (explicitPaidAt) {
        paidAt = explicitPaidAt;
      } else if (paypalMatch) {
        paidAt = paypalMatch.paidAt;
        feeMinor = paypalMatch.feeMinor;
      } else {
        paidDateEstimated = true;
        missingPaidDateCount += 1;
        if (defaults.missingPaidDateStrategy === "today") {
          paidAt = todayIso;
        } else if (
          defaults.missingPaidDateStrategy === "custom" &&
          defaults.customPaidDate
        ) {
          paidAt = defaults.customPaidDate;
        } else {
          paidAt = jobDate;
        }
        warnings.push(`Paid date missing; using ${paidAt}`);
      }
    }

    const invoiceRefRaw = getText(row, "invoiceRef").replaceAll(/\s+/g, " ").trim();
    const invoiceRef = invoiceRefRaw || null;

    const revisionsText = getText(row, "revisions");
    const revisionsNum = Number.parseInt(revisionsText, 10);
    const revisions =
      Number.isFinite(revisionsNum) && revisionsNum >= 0 ? revisionsNum : 0;

    const fxRateToVnd = currency === "VND" ? 1 : defaults.defaultFxRateToVnd;

    const sourceRowHash = computeSourceRowHash({
      code,
      clientNameNormalized,
      jobDate,
      title,
      amountMinor,
      currency,
    });

    totals[currency].billedMinor += amountMinor;
    totals[currency].count += 1;
    if (isPaid) {
      totals[currency].paidMinor += amountMinor;
    } else if (workStatus !== "cancelled") {
      totals[currency].unpaidMinor += amountMinor;
    }

    validRows.push({
      rowNumber: row.rowNumber,
      sourceRowHash,
      code,
      clientName,
      clientNameNormalized,
      title,
      type,
      amountMinor,
      currency,
      fxRateToVnd,
      jobDate,
      dueDate,
      workStatus,
      isPaid,
      paidAt,
      paidDateEstimated,
      feeMinor,
      invoiceRef,
      brief: getText(row, "brief") || null,
      inputUrl: getText(row, "inputUrl") || null,
      outputUrl: getText(row, "outputUrl") || null,
      revisions,
      notes: getText(row, "notes") || null,
      warnings,
    });
  }

  const allClientNames = [
    ...existingClientNames,
    ...validRows.map((r) => r.clientName),
  ];
  const nearDuplicates = findNearDuplicateClients(allClientNames);

  return {
    validRows,
    skippedRows,
    errors,
    nearDuplicates,
    missingPaidDateCount,
    totals,
  };
}
