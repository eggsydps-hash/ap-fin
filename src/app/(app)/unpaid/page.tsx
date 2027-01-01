import { UnpaidView } from "@/components/unpaid-view";
import { getJobsWithBalances } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function UnpaidPage() {
  const { jobs, dbConfigured } = await getJobsWithBalances();
  return <UnpaidView initialJobs={jobs} dbConfigured={dbConfigured} />;
}
