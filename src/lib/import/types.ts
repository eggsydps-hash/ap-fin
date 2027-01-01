import { z } from "zod";
import { CURRENCIES, JOB_TYPES, WORK_STATUSES } from "@/db/schema";

export const IMPORT_FIELDS = [
  "jobDate",
  "code",
  "client",
  "title",
  "type",
  "amount",
  "extra",
  "discount",
  "currency",
  "dueDate",
  "workStatus",
  "paymentStatus",
  "paidAt",
  "invoiceRef",
  "brief",
  "inputUrl",
  "outputUrl",
  "revisions",
  "notes",
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  jobDate: "Job Date",
  code: "Job Code",
  client: "Client",
  title: "Project / Title",
  type: "Category / Type",
  amount: "Price / Amount",
  extra: "Extra",
  discount: "Discount",
  currency: "Currency",
  dueDate: "Due Date / Deadline",
  workStatus: "Work Status",
  paymentStatus: "Payment Status",
  paidAt: "Payment Date",
  invoiceRef: "Invoice / PayPal ID",
  brief: "Brief",
  inputUrl: "Input Link",
  outputUrl: "Output Link",
  revisions: "Revisions",
  notes: "Notes",
};

export const REQUIRED_IMPORT_FIELDS: readonly ImportField[] = [
  "jobDate",
  "client",
  "amount",
];

/** Maps an ImportField to a 0-based column index (or null if unmapped). */
export type ColumnMapping = Partial<Record<ImportField, number | null>>;

export const columnMappingSchema = z.record(
  z.enum(IMPORT_FIELDS),
  z.number().int().min(0).max(500).nullable(),
);

export const commitDefaultsSchema = z.object({
  defaultCurrency: z.enum(CURRENCIES).default("USD"),
  defaultFxRateToVnd: z.number().int().positive().max(1_000_000).default(25000),
  defaultPaymentTermsDays: z.number().int().min(0).max(365).default(14),
  defaultWorkStatus: z.enum(WORK_STATUSES).default("in_progress"),
  defaultMarkPaid: z.boolean().default(false),
  missingPaidDateStrategy: z
    .enum(["job_date", "today", "custom"])
    .default("job_date"),
  customPaidDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type CommitDefaults = z.infer<typeof commitDefaultsSchema>;

export const previewRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  sourceRowHash: z.string().min(1),
  code: z.string().max(100).nullable(),
  clientName: z.string().min(1).max(200),
  clientNameNormalized: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
  type: z.enum(JOB_TYPES),
  amountMinor: z.number().int(),
  currency: z.enum(CURRENCIES),
  fxRateToVnd: z.number().int().positive(),
  jobDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  workStatus: z.enum(WORK_STATUSES),
  isPaid: z.boolean(),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  paidDateEstimated: z.boolean(),
  feeMinor: z.number().int().min(0).default(0),
  invoiceRef: z.string().max(200).nullable(),
  brief: z.string().max(2000).nullable(),
  inputUrl: z.string().max(2000).nullable(),
  outputUrl: z.string().max(2000).nullable(),
  revisions: z.number().int().min(0).max(1000),
  notes: z.string().max(4000).nullable(),
  warnings: z.array(z.string()),
});

export type NormalizedImportRow = z.infer<typeof previewRowSchema>;

export interface SkippedRow {
  rowNumber: number;
  reason: string;
  sample: string;
}

export interface RowError {
  rowNumber: number;
  field: string;
  message: string;
}

export interface NearDuplicateFlag {
  a: string;
  b: string;
  reason: string;
}

export interface ImportTotalsByCurrency {
  USD: { billedMinor: number; paidMinor: number; unpaidMinor: number; count: number };
  VND: { billedMinor: number; paidMinor: number; unpaidMinor: number; count: number };
}

export interface ImportPreviewResult {
  validRows: NormalizedImportRow[];
  skippedRows: SkippedRow[];
  errors: RowError[];
  nearDuplicates: NearDuplicateFlag[];
  missingPaidDateCount: number;
  totals: ImportTotalsByCurrency;
}

export interface ParsedSheetData {
  name: string;
  rowCount: number;
  headers: string[];
  suggestedMapping: ColumnMapping;
  headerRowIndex: number;
  sampleRows: string[][];
}
