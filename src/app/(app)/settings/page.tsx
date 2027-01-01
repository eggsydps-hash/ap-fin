import { Settings } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { SettingsForm } from "@/components/settings-form";
import type { Currency } from "@/db/schema";
import { getWorkspaceSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const current = await getWorkspaceSettings();
  const dbConfigured = Boolean(process.env.DATABASE_URL);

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
        subtitle="Saved exchange rates remain locked on historical records"
        footerLeft="CSV export arrives in Phase 6"
      >
        <SettingsForm
          initial={{
            workspaceName: current.workspaceName,
            baseCurrency: current.baseCurrency as Currency,
            defaultPaymentTermsDays: current.defaultPaymentTermsDays,
            defaultUsdRate: current.defaultUsdRate,
          }}
          dbConfigured={dbConfigured}
        />
      </DashboardCard>
    </div>
  );
}
