import { Settings } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";

export default function SettingsPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="text-[13px] text-muted">
          Base currency, default payment terms, USD/VND exchange rate, and CSV
          export.
        </p>
      </div>

      <DashboardCard
        icon={<Settings className="h-4 w-4" />}
        title="Workspace preferences"
        subtitle="Defaults: VND base currency · 14-day terms · 25,000 VND/USD"
        footerLeft="CSV export arrives in Phase 6"
      >
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
          Settings form and CSV export will be wired up in upcoming phases.
        </div>
      </DashboardCard>
    </div>
  );
}
