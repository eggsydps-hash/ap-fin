import { Briefcase } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";

export default function JobsPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Jobs
        </h1>
        <p className="text-[13px] text-muted">
          Search, sort, filter, add, edit, and record payments for jobs.
        </p>
      </div>

      <DashboardCard
        icon={<Briefcase className="h-4 w-4" />}
        title="All jobs"
        subtitle="Built in Phase 3"
        footerLeft="0 jobs"
      >
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
          Jobs table and add/edit forms will be built in Phase 3.
        </div>
      </DashboardCard>
    </div>
  );
}
