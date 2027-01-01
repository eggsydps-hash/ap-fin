import { OverviewDashboard } from "@/components/overview-dashboard";
import { computeOverviewAnalytics, parseOverviewFilters } from "@/lib/analytics";
import {
  getClientsWithStats,
  getJobsWithBalances,
  getWorkspaceSettings,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

interface OverviewPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function OverviewPage({ searchParams }: OverviewPageProps) {
  const [rawParams, jobsData, clientsData, workspaceSettings] = await Promise.all([
    searchParams,
    getJobsWithBalances(),
    getClientsWithStats(),
    getWorkspaceSettings(),
  ]);

  const filters = parseOverviewFilters(rawParams);
  const analytics = computeOverviewAnalytics({
    jobs: jobsData.jobs,
    clients: clientsData.clients,
    filters,
    baseCurrency: workspaceSettings.baseCurrency,
  });

  return (
    <OverviewDashboard
      analytics={analytics}
      filters={filters}
      allJobs={jobsData.jobs}
      allClients={clientsData.clients}
      dbConfigured={jobsData.dbConfigured}
      baseCurrency={workspaceSettings.baseCurrency}
    />
  );
}
