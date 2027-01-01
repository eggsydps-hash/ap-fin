import {
  bigint,
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const CURRENCIES = ["USD", "VND"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const JOB_TYPES = [
  "Basic",
  "Standard",
  "Premium",
  "Custom",
  "Event",
  "Other",
] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const WORK_STATUSES = ["in_progress", "delivered", "cancelled"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const clients = pgTable("clients", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  nameNormalized: text("name_normalized").notNull().unique(),
  color: text("color").notNull(),
  contact: text("contact"),
  socialUrl: text("social_url"),
  source: text("source"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const importBatches = pgTable("import_batches", {
  id: uuid("id").defaultRandom().primaryKey(),
  filename: text("filename").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  rowsTotal: integer("rows_total").notNull(),
  rowsImported: integer("rows_imported").notNull(),
  rowsSkipped: integer("rows_skipped").notNull(),
  status: text("status").notNull().default("completed"),
});

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code"),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    type: text("type").notNull().default("Custom"),
    /** Integer minor units: USD = cents (2 decimals), VND = dong (0 decimals). */
    amount: bigint("amount", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("USD"),
    /** Saved VND per 1 unit of currency (1 for VND, e.g. 25000 for USD). */
    fxRateToVnd: integer("fx_rate_to_vnd").notNull().default(25000),
    jobDate: date("job_date").notNull(),
    deliveredDate: date("delivered_date"),
    dueDate: date("due_date"),
    workStatus: text("work_status").notNull().default("in_progress"),
    brief: text("brief"),
    inputUrl: text("input_url"),
    outputUrl: text("output_url"),
    revisions: integer("revisions").notNull().default(0),
    notes: text("notes"),
    importBatchId: uuid("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    sourceRowHash: text("source_row_hash").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("jobs_code_idx").on(table.code),
    index("jobs_client_id_idx").on(table.clientId),
    index("jobs_job_date_idx").on(table.jobDate),
    index("jobs_due_date_idx").on(table.dueDate),
    index("jobs_import_batch_id_idx").on(table.importBatchId),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    /** Gross payment amount in the job's currency minor units. */
    amount: bigint("amount", { mode: "number" }).notNull(),
    /** Payment processor fee (e.g. PayPal fee) in the same minor units. */
    feeAmount: bigint("fee_amount", { mode: "number" }).notNull().default(0),
    paidAt: date("paid_at").notNull(),
    fxRateToVnd: integer("fx_rate_to_vnd").notNull().default(25000),
    method: text("method"),
    /** External reference such as a PayPal transaction ID. */
    reference: text("reference"),
    note: text("note"),
    /** True when paid_at was inferred during import rather than present in the source. */
    dateEstimated: boolean("date_estimated").notNull().default(false),
    importBatchId: uuid("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("payments_job_id_idx").on(table.jobId),
    index("payments_paid_at_idx").on(table.paidAt),
    index("payments_import_batch_id_idx").on(table.importBatchId),
  ],
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  workspaceName: text("workspace_name").notNull().default("AP Fin"),
  baseCurrency: text("base_currency").notNull().default("VND"),
  defaultPaymentTermsDays: integer("default_payment_terms_days")
    .notNull()
    .default(14),
  defaultUsdRate: integer("default_usd_rate").notNull().default(25000),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Client = typeof clients.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type ImportBatch = typeof importBatches.$inferSelect;
export type Settings = typeof settings.$inferSelect;
