import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Briefcase } from "lucide-react";
import { ClientDetailActions } from "@/components/client-detail-actions";
import { ClientJobsTable } from "@/components/client-jobs-table";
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
  const receivedMinor = client.receivedUsdMinor;
  const unpaidMinor = client.unpaidUsdMinor;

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
          <p className="text-[12px] text-muted">Total received (Gross)</p>
          <p className="tabular-nums mt-1 text-[22px] font-semibold">
            {formatMoney(receivedMinor, "USD")}
          </p>
          <p className="tabular-nums mt-1 text-[12px] text-muted">
            Net {formatMoney(client.netReceivedUsdMinor, "USD")} · Fees{" "}
            {formatMoney(client.feeUsdMinor, "USD")}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-4">
          <p className="text-[12px] text-muted">Unpaid balance</p>
          <p
            className={cn(
              "tabular-nums mt-1 text-[22px] font-semibold",
              unpaidMinor > 0 ? "text-negative" : "text-foreground",
            )}
          >
            {formatMoney(unpaidMinor, "USD")}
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
        <ClientJobsTable
          jobs={clientJobs}
          clients={clientsData.clients.map((c) => ({ id: c.id, name: c.name }))}
          defaultUsdRate={workspaceSettings.defaultUsdRate}
        />
      </DashboardCard>
    </div>
  );
}
