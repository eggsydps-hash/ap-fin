import { formatMoney, toVndMinorUnits } from "./money";
import type { ClientWithStats, JobWithDerived } from "./queries";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const NUMERIC_RE = /^-?\d+(\.\d+)?$/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula
 * injection on non-numeric strings starting with =, +, -, @, tab, or CR.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);

  if (
    typeof value === "string" &&
    FORMULA_PREFIX_RE.test(str) &&
    !NUMERIC_RE.test(str)
  ) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function toCsvLine(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map((cell) => escapeCsvCell(cell)).join(",");
}

export function buildJobsCsv(jobs: JobWithDerived[]): string {
  const header = toCsvLine([
    "code",
    "client",
    "title",
    "type",
    "currency",
    "amount_minor",
    "amount_formatted",
    "paid_minor",
    "outstanding_minor",
    "fx_rate_to_vnd",
    "amount_vnd_minor",
    "job_date",
    "delivered_date",
    "due_date",
    "work_status",
    "payment_status",
    "is_overdue",
    "days_overdue",
    "revisions",
    "notes",
  ]);

  const rows = jobs.map((job) =>
    toCsvLine([
      job.code,
      job.clientName,
      job.title,
      job.type,
      job.currency,
      job.amountMinor,
      formatMoney(job.amountMinor, job.currency),
      job.paidMinor,
      job.derived.outstandingMinor,
      job.fxRateToVnd,
      toVndMinorUnits(job.amountMinor, job.currency, job.fxRateToVnd),
      job.jobDate,
      job.deliveredDate,
      job.dueDate,
      job.workStatus,
      job.derived.status,
      job.derived.isOverdue ? "yes" : "no",
      job.derived.daysOverdue,
      job.revisions,
      job.notes,
    ]),
  );

  return [header, ...rows].join("\r\n") + "\r\n";
}

export function buildPaymentsCsv(jobs: JobWithDerived[]): string {
  const header = toCsvLine([
    "paid_at",
    "job_code",
    "client",
    "job_title",
    "currency",
    "amount_minor",
    "amount_formatted",
    "fee_minor",
    "fx_rate_to_vnd",
    "amount_vnd_minor",
    "method",
    "reference",
    "date_estimated",
    "note",
  ]);

  const entries: Array<{ job: JobWithDerived; payment: JobWithDerived["payments"][number] }> = [];
  for (const job of jobs) {
    for (const payment of job.payments) {
      entries.push({ job, payment });
    }
  }
  entries.sort((a, b) => b.payment.paidAt.localeCompare(a.payment.paidAt));

  const rows = entries.map(({ job, payment }) =>
    toCsvLine([
      payment.paidAt,
      job.code,
      job.clientName,
      job.title,
      job.currency,
      payment.amountMinor,
      formatMoney(payment.amountMinor, job.currency),
      payment.feeMinor,
      payment.fxRateToVnd,
      toVndMinorUnits(payment.amountMinor, job.currency, payment.fxRateToVnd),
      payment.method,
      payment.reference,
      payment.dateEstimated ? "yes" : "no",
      payment.note,
    ]),
  );

  return [header, ...rows].join("\r\n") + "\r\n";
}

export function buildClientsCsv(clients: ClientWithStats[]): string {
  const header = toCsvLine([
    "name",
    "contact",
    "social_url",
    "source",
    "job_count",
    "billed_vnd_minor",
    "received_vnd_minor",
    "unpaid_vnd_minor",
    "billed_usd_minor",
    "received_usd_minor",
    "unpaid_usd_minor",
    "avg_days_to_pay",
    "notes",
  ]);

  const rows = clients.map((client) =>
    toCsvLine([
      client.name,
      client.contact,
      client.socialUrl,
      client.source,
      client.jobCount,
      client.billedVndMinor,
      client.receivedVndMinor,
      client.unpaidVndMinor,
      client.billedUsdMinor,
      client.receivedUsdMinor,
      client.unpaidUsdMinor,
      client.avgDaysToPay,
      client.notes,
    ]),
  );

  return [header, ...rows].join("\r\n") + "\r\n";
}
