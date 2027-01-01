import { JobsView } from "@/components/jobs-view";
import {
  getClientsWithStats,
  getJobsWithBalances,
  getWorkspaceSettings,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

interface JobsPageProps {
  searchParams: Promise<{ new?: string }>;
}

export default async function JobsPage({ searchParams }: JobsPageProps) {
  const [params, jobsData, clientsData, settings] = await Promise.all([
    searchParams,
    getJobsWithBalances(),
    getClientsWithStats(),
    getWorkspaceSettings(),
  ]);

  return (
    <JobsView
      initialJobs={jobsData.jobs}
      clients={clientsData.clients}
      defaultUsdRate={settings.defaultUsdRate}
      dbConfigured={jobsData.dbConfigured}
      autoOpenAdd={params.new === "1"}
    />
  );
}
