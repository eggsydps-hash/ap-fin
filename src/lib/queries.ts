import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  clients,
  jobs,
  payments,
  settings,
  type Currency,
  type JobType,
  type Payment,
  type Settings,
  type WorkStatus,
} from "@/db/schema";
import { diffDays, getTodayIsoDate } from "./dates";
import { toVndMinorUnits } from "./money";
import {
  derivePaymentState,
  type DerivedPaymentState,
} from "./status";

export interface JobWithDerived {
  id: string;
  code: string | null;
  clientId: string;
  clientName: string;
  clientColor: string;
  title: string;
  type: JobType;
  amountMinor: number;
  currency: Currency;
  fxRateToVnd: number;
  jobDate: string;
  deliveredDate: string | null;
  dueDate: string | null;
  workStatus: WorkStatus;
  brief: string | null;
  inputUrl: string | null;
  outputUrl: string | null;
  revisions: number;
  notes: string | null;
  paidMinor: number;
  feeMinor: number;
  payments: Array<{
    id: string;
    amountMinor: number;
    feeMinor: number;
    paidAt: string;
    fxRateToVnd: number;
    method: string | null;
    reference: string | null;
    note: string | null;
    dateEstimated: boolean;
  }>;
  derived: DerivedPaymentState;
}

export interface ClientWithStats {
  id: string;
  name: string;
  color: string;
  contact: string | null;
  socialUrl: string | null;
  source: string | null;
  notes: string | null;
  jobCount: number;
  billedVndMinor: number;
  receivedVndMinor: number;
  unpaidVndMinor: number;
  billedUsdMinor: number;
  receivedUsdMinor: number;
  feeUsdMinor: number;
  netReceivedUsdMinor: number;
  unpaidUsdMinor: number;
  avgDaysToPay: number | null;
}

export type WorkspaceSettings = Omit<Settings, "updatedAt" | "baseCurrency"> & {
  baseCurrency: Currency;
};

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  id: 1,
  workspaceName: "AP Fin",
  baseCurrency: "USD",
  defaultPaymentTermsDays: 14,
  defaultUsdRate: 25000,
};

export async function getWorkspaceSettings(): Promise<WorkspaceSettings> {
  if (!process.env.DATABASE_URL) return DEFAULT_SETTINGS;
  try {
    const db = getDb();
    const [row] = await db.select().from(settings).where(eq(settings.id, 1));
    if (!row) return DEFAULT_SETTINGS;
    return {
      id: row.id,
      workspaceName: row.workspaceName,
      baseCurrency: "USD",
      defaultPaymentTermsDays: row.defaultPaymentTermsDays,
      defaultUsdRate: row.defaultUsdRate,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function getJobsWithBalances(): Promise<{
  jobs: JobWithDerived[];
  dbConfigured: boolean;
}> {
  if (!process.env.DATABASE_URL) {
    return { jobs: [], dbConfigured: false };
  }

  const db = getDb();
  const [jobRows, clientRows, paymentRows] = await Promise.all([
    db.select().from(jobs).orderBy(desc(jobs.jobDate), desc(jobs.createdAt)),
    db.select().from(clients),
    db.select().from(payments).orderBy(desc(payments.paidAt)),
  ]);

  const clientMap = new Map(clientRows.map((c) => [c.id, c]));
  const paymentsByJob = new Map<string, Payment[]>();
  for (const p of paymentRows) {
    const list = paymentsByJob.get(p.jobId) ?? [];
    list.push(p);
    paymentsByJob.set(p.jobId, list);
  }

  const todayIso = getTodayIsoDate();

  const result: JobWithDerived[] = jobRows.map((job) => {
    const client = clientMap.get(job.clientId);
    const jobPayments = paymentsByJob.get(job.id) ?? [];
    const paidMinor = jobPayments.reduce((sum, p) => sum + p.amount, 0);
    const feeMinor = jobPayments.reduce((sum, p) => sum + p.feeAmount, 0);
    const workStatus = job.workStatus as WorkStatus;
    const derived = derivePaymentState({
      amountMinor: job.amount,
      paidMinor,
      workStatus,
      dueDate: job.dueDate,
      todayIso,
    });

    return {
      id: job.id,
      code: job.code,
      clientId: job.clientId,
      clientName: client?.name ?? "Unknown",
      clientColor: client?.color ?? "#000000",
      title: job.title,
      type: job.type as JobType,
      amountMinor: job.amount,
      currency: job.currency as Currency,
      fxRateToVnd: job.fxRateToVnd,
      jobDate: job.jobDate,
      deliveredDate: job.deliveredDate,
      dueDate: job.dueDate,
      workStatus,
      brief: job.brief,
      inputUrl: job.inputUrl,
      outputUrl: job.outputUrl,
      revisions: job.revisions,
      notes: job.notes,
      paidMinor,
      feeMinor,
      payments: jobPayments.map((p) => ({
        id: p.id,
        amountMinor: p.amount,
        feeMinor: p.feeAmount,
        paidAt: p.paidAt,
        fxRateToVnd: p.fxRateToVnd,
        method: p.method,
        reference: p.reference,
        note: p.note,
        dateEstimated: p.dateEstimated,
      })),
      derived,
    };
  });

  return { jobs: result, dbConfigured: true };
}

export async function getClientsWithStats(): Promise<{
  clients: ClientWithStats[];
  dbConfigured: boolean;
}> {
  if (!process.env.DATABASE_URL) {
    return { clients: [], dbConfigured: false };
  }

  const db = getDb();
  const [clientRows, jobData] = await Promise.all([
    db.select().from(clients).orderBy(clients.name),
    getJobsWithBalances(),
  ]);

  const statsMap = new Map<
    string,
    {
      jobCount: number;
      billedVndMinor: number;
      receivedVndMinor: number;
      unpaidVndMinor: number;
      billedUsdMinor: number;
      receivedUsdMinor: number;
      feeUsdMinor: number;
      unpaidUsdMinor: number;
      payDays: number[];
    }
  >();

  for (const job of jobData.jobs) {
    const entry = statsMap.get(job.clientId) ?? {
      jobCount: 0,
      billedVndMinor: 0,
      receivedVndMinor: 0,
      unpaidVndMinor: 0,
      billedUsdMinor: 0,
      receivedUsdMinor: 0,
      feeUsdMinor: 0,
      unpaidUsdMinor: 0,
      payDays: [],
    };
    entry.jobCount += 1;

    if (job.workStatus !== "cancelled") {
      entry.billedVndMinor += toVndMinorUnits(
        job.amountMinor,
        job.currency,
        job.fxRateToVnd,
      );
      entry.unpaidVndMinor += toVndMinorUnits(
        job.derived.outstandingMinor,
        job.currency,
        job.fxRateToVnd,
      );
      if (job.currency === "USD") {
        entry.billedUsdMinor += job.amountMinor;
        entry.unpaidUsdMinor += job.derived.outstandingMinor;
      }
    }

    for (const p of job.payments) {
      entry.receivedVndMinor += toVndMinorUnits(
        p.amountMinor,
        job.currency,
        p.fxRateToVnd,
      );
      if (job.currency === "USD") {
        entry.receivedUsdMinor += p.amountMinor;
        entry.feeUsdMinor += p.feeMinor;
      }
      if (!p.dateEstimated) {
        const days = diffDays(job.jobDate, p.paidAt);
        if (days >= 0) entry.payDays.push(days);
      }
    }

    statsMap.set(job.clientId, entry);
  }

  const result: ClientWithStats[] = clientRows.map((c) => {
    const s = statsMap.get(c.id);
    const avgDaysToPay =
      s && s.payDays.length > 0
        ? Math.round(
            s.payDays.reduce((sum, d) => sum + d, 0) / s.payDays.length,
          )
        : null;
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      contact: c.contact,
      socialUrl: c.socialUrl,
      source: c.source,
      notes: c.notes,
      jobCount: s?.jobCount ?? 0,
      billedVndMinor: s?.billedVndMinor ?? 0,
      receivedVndMinor: s?.receivedVndMinor ?? 0,
      unpaidVndMinor: s?.unpaidVndMinor ?? 0,
      billedUsdMinor: s?.billedUsdMinor ?? 0,
      receivedUsdMinor: s?.receivedUsdMinor ?? 0,
      feeUsdMinor: s?.feeUsdMinor ?? 0,
      netReceivedUsdMinor: (s?.receivedUsdMinor ?? 0) - (s?.feeUsdMinor ?? 0),
      unpaidUsdMinor: s?.unpaidUsdMinor ?? 0,
      avgDaysToPay,
    };
  });

  result.sort((a, b) => b.receivedUsdMinor - a.receivedUsdMinor);
  return { clients: result, dbConfigured: true };
}

export async function getUnpaidCount(): Promise<number> {
  if (!process.env.DATABASE_URL) return 0;
  try {
    const { jobs: allJobs } = await getJobsWithBalances();
    return allJobs.filter((j) => j.derived.outstandingMinor > 0).length;
  } catch {
    return 0;
  }
}
