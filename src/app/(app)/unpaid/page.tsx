import { ClockAlert } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";

export default function UnpaidPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Unpaid
        </h1>
        <p className="text-[13px] text-muted">
          Outstanding jobs sorted oldest first, with aging buckets and quick
          payment actions.
        </p>
      </div>

      <DashboardCard
        icon={<ClockAlert className="h-4 w-4" />}
        title="Aging & overdue jobs"
        subtitle="Built in Phase 4"
        footerLeft="Buckets: not due, 1–30, 31–60, 60+ days late"
      >
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
          Unpaid queue and aging breakdown will be built in Phase 4.
        </div>
      </DashboardCard>
    </div>
  );
}
