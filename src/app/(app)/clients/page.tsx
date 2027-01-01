import { Users } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";

export default function ClientsPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Clients
        </h1>
        <p className="text-[13px] text-muted">
          Client totals, unpaid balances, average days to pay, and job history.
        </p>
      </div>

      <DashboardCard
        icon={<Users className="h-4 w-4" />}
        title="Client directory"
        subtitle="Built in Phase 3"
        footerLeft="0 clients"
      >
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
          Client list and detail views will be built in Phase 3.
        </div>
      </DashboardCard>
    </div>
  );
}
