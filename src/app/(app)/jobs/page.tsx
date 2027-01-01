import { JobsView } from "@/components/jobs-view";
import {
  getClientsWithStats,
  getJobsWithBalances,
  getWorkspaceSettings,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const [jobsData, clientsData, settings] = await Promise.all([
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
    />
  );
}
