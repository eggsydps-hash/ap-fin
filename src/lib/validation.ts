import { z } from "zod";
import { CURRENCIES, JOB_TYPES, WORK_STATUSES } from "@/db/schema";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

export const createClientSchema = z.object({
  name: z.string().trim().min(1, "Client name is required").max(200),
  contact: optionalTrimmed(300),
  socialUrl: optionalTrimmed(500),
  source: optionalTrimmed(200),
  notes: optionalTrimmed(2000),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code")
    .optional(),
});

export const updateClientSchema = createClientSchema.partial();

export const createJobSchema = z.object({
  clientId: z.string().uuid("Select a valid client"),
  code: optionalTrimmed(100),
  title: z.string().trim().min(1, "Job title is required").max(300),
  type: z.enum(JOB_TYPES).default("Custom"),
  /** Integer minor units (USD cents or VND dong). */
  amountMinor: z
    .number()
    .int("Amount must be integer minor units")
    .min(0, "Amount cannot be negative")
    .max(100_000_000_000),
  currency: z.enum(CURRENCIES).default("USD"),
  fxRateToVnd: z
    .number()
    .int("Exchange rate must be an integer")
    .positive("Exchange rate must be positive")
    .max(1_000_000)
    .default(25000),
  jobDate: z.string().regex(isoDateRegex, "Invalid job date (YYYY-MM-DD)"),
  deliveredDate: z
    .string()
    .regex(isoDateRegex, "Invalid delivered date")
    .optional()
    .nullable()
    .transform((v) => v || null),
  dueDate: z
    .string()
    .regex(isoDateRegex, "Invalid due date")
    .optional()
    .nullable()
    .transform((v) => v || null),
  workStatus: z.enum(WORK_STATUSES).default("in_progress"),
  brief: optionalTrimmed(2000),
  inputUrl: optionalTrimmed(2000),
  outputUrl: optionalTrimmed(2000),
  revisions: z.number().int().min(0).max(1000).default(0),
  notes: optionalTrimmed(4000),
});

export const updateJobSchema = createJobSchema.partial();

export const createPaymentSchema = z.object({
  jobId: z.string().uuid("Invalid job ID"),
  /** Gross payment amount in job currency minor units. */
  amountMinor: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Payment amount must be greater than zero")
    .max(100_000_000_000),
  /** Optional fee (e.g. PayPal fee) in same minor units. */
  feeMinor: z
    .number()
    .int("Fee must be integer minor units")
    .min(0, "Fee cannot be negative")
    .max(100_000_000_000)
    .default(0),
  paidAt: z.string().regex(isoDateRegex, "Invalid payment date (YYYY-MM-DD)"),
  fxRateToVnd: z
    .number()
    .int("Exchange rate must be an integer")
    .positive("Exchange rate must be positive")
    .max(1_000_000)
    .optional(),
  method: optionalTrimmed(100),
  reference: optionalTrimmed(200),
  note: optionalTrimmed(1000),
});

export const updatePaymentSchema = z.object({
  amountMinor: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Payment amount must be greater than zero")
    .max(100_000_000_000)
    .optional(),
  feeMinor: z
    .number()
    .int("Fee must be integer minor units")
    .min(0, "Fee cannot be negative")
    .max(100_000_000_000)
    .optional(),
  paidAt: z
    .string()
    .regex(isoDateRegex, "Invalid payment date (YYYY-MM-DD)")
    .optional(),
  method: optionalTrimmed(100),
  reference: optionalTrimmed(200),
  note: optionalTrimmed(1000),
});

export const mergeClientsSchema = z
  .object({
    sourceClientId: z.string().uuid("Select the duplicate client to merge"),
    targetClientId: z.string().uuid("Select the client to keep"),
  })
  .refine((d) => d.sourceClientId !== d.targetClientId, {
    message: "Source and target clients must be different.",
  });

export const updateSettingsSchema = z.object({
  workspaceName: z.string().trim().min(1).max(100).optional(),
  baseCurrency: z.enum(CURRENCIES).optional(),
  defaultPaymentTermsDays: z.number().int().min(0).max(365).optional(),
  defaultUsdRate: z.number().int().positive().max(1_000_000).optional(),
});
