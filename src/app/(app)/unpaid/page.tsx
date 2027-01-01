import { UnpaidView } from "@/components/unpaid-view";
import {
  getClientsWithStats,
  getJobsWithBalances,
  getWorkspaceSettings,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function UnpaidPage() {
  const [{ jobs, dbConfigured }, clientsData, workspaceSettings] =
    await Promise.all([
      getJobsWithBalances(),
      getClientsWithStats(),
      getWorkspaceSettings(),
    ]);
  return (
    <UnpaidView
      initialJobs={jobs}
      dbConfigured={dbConfigured}
      clients={clientsData.clients.map((c) => ({ id: c.id, name: c.name }))}
      defaultUsdRate={workspaceSettings.defaultUsdRate}
    />
  );
}
