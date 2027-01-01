import { Download, Settings } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";
import { SettingsForm } from "@/components/settings-form";
import type { Currency } from "@/db/schema";
import { getWorkspaceSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

const EXPORT_OPTIONS = [
  {
    dataset: "jobs",
    label: "Jobs CSV",
    description:
      "All jobs with minor-unit amounts, saved FX rates, VND equivalents, and derived payment status.",
  },
  {
    dataset: "payments",
    label: "Payments CSV",
    description:
      "Every recorded payment with paid_at date, fee amount, method, reference ID, and VND equivalent.",
  },
  {
    dataset: "clients",
    label: "Clients CSV",
    description:
      "Client directory with billed, received, unpaid balances, and average days to pay.",
  },
];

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
        footerLeft="Changes apply to newly created jobs and defaults"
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

      <DashboardCard
        icon={<Download className="h-4 w-4" />}
        title="Export data (CSV)"
        subtitle="UTF-8 downloads protected by your session"
        footerLeft="Includes integer minor units and formula-injection escaping"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {EXPORT_OPTIONS.map((opt) => (
            <div
              key={opt.dataset}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface-muted/40 p-4"
            >
              <div>
                <p className="text-[13px] font-semibold text-foreground">
                  {opt.label}
                </p>
                <p className="mt-1 text-[12px] text-muted">
                  {opt.description}
                </p>
              </div>
              <a
                href={`/api/export/csv?dataset=${opt.dataset}`}
                download
                className="inline-flex h-8 w-fit items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-muted"
              >
                <Download className="h-3.5 w-3.5 text-muted" />
                Download {opt.dataset}.csv
              </a>
            </div>
          ))}
        </div>
      </DashboardCard>
    </div>
  );
}
