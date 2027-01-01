import { UnpaidView } from "@/components/unpaid-view";
import { getJobsWithBalances, getWorkspaceSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function UnpaidPage() {
  const [{ jobs, dbConfigured }, workspaceSettings] = await Promise.all([
    getJobsWithBalances(),
    getWorkspaceSettings(),
  ]);
  return (
    <UnpaidView
      initialJobs={jobs}
      dbConfigured={dbConfigured}
      baseCurrency={workspaceSettings.baseCurrency}
    />
  );
}
