import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Briefcase } from "lucide-react";
import { ClientDetailActions } from "@/components/client-detail-actions";
import { DashboardCard } from "@/components/dashboard-card";
import { formatMoney } from "@/lib/money";
import {
  getClientsWithStats,
  getJobsWithBalances,
  getWorkspaceSettings,
} from "@/lib/queries";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface ClientDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ClientDetailPage({
  params,
}: ClientDetailPageProps) {
  const { id } = await params;
  const [clientsData, jobsData, workspaceSettings] = await Promise.all([
    getClientsWithStats(),
    getJobsWithBalances(),
    getWorkspaceSettings(),
  ]);

  const client = clientsData.clients.find((c) => c.id === id);
  if (!client) {
    notFound();
  }

  const clientJobs = jobsData.jobs.filter((j) => j.clientId === client.id);
  const baseCurrency = workspaceSettings.baseCurrency;
  const receivedMinor =
    baseCurrency === "USD" ? client.receivedUsdMinor : client.receivedVndMinor;
  const unpaidMinor =
    baseCurrency === "USD" ? client.unpaidUsdMinor : client.unpaidVndMinor;

  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to clients
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="h-4 w-4 rounded-full"
            style={{ backgroundColor: client.color }}
          />
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight text-foreground">
              {client.name}
            </h1>
            <p className="text-[13px] text-muted">
              {[client.contact, client.source].filter(Boolean).join(" · ") ||
                "No contact info"}
            </p>
          </div>
        </div>
        <ClientDetailActions client={client} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border p-4">
          <p className="text-[12px] text-muted">
            Total received ({baseCurrency})
          </p>
          <p className="tabular-nums mt-1 text-[22px] font-semibold">
            {formatMoney(receivedMinor, baseCurrency)}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-4">
          <p className="text-[12px] text-muted">
            Unpaid balance ({baseCurrency})
          </p>
          <p
            className={cn(
              "tabular-nums mt-1 text-[22px] font-semibold",
              unpaidMinor > 0 ? "text-negative" : "text-foreground",
            )}
          >
            {formatMoney(unpaidMinor, baseCurrency)}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-4">
          <p className="text-[12px] text-muted">Total jobs</p>
          <p className="tabular-nums mt-1 text-[22px] font-semibold">
            {client.jobCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-4">
          <p className="text-[12px] text-muted">Avg days to pay</p>
          <p className="tabular-nums mt-1 text-[22px] font-semibold">
            {client.avgDaysToPay !== null ? `${client.avgDaysToPay}d` : "—"}
          </p>
        </div>
      </div>

      <DashboardCard
        icon={<Briefcase className="h-4 w-4" />}
        title="Job history"
        subtitle={`${clientJobs.length} job(s)`}
        footerHref="/jobs"
        footerLabel="Manage all jobs"
      >
        {clientJobs.length === 0 ? (
          <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
            No jobs recorded for this client yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border text-[12px] text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Project</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 text-right font-medium">Amount</th>
                  <th className="py-2 pr-3 text-right font-medium">Paid</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {clientJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="tabular-nums py-2.5 pr-3 text-[12px] text-muted">
                      {job.jobDate}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{job.title}</td>
                    <td className="py-2.5 pr-3 text-[12px] text-muted">
                      {job.type}
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right font-medium">
                      {formatMoney(job.amountMinor, job.currency)}
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                      {formatMoney(job.paidMinor, job.currency)}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[11px] font-medium",
                          job.derived.status === "paid"
                            ? "bg-positive/10 text-positive"
                            : job.derived.isOverdue
                              ? "bg-negative/10 text-negative"
                              : "bg-surface-muted text-muted",
                        )}
                      >
                        {job.derived.isOverdue
                          ? `${job.derived.daysOverdue}d late`
                          : job.derived.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardCard>
    </div>
  );
}
