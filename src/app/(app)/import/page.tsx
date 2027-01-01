import { FileSpreadsheet } from "lucide-react";
import { DashboardCard } from "@/components/dashboard-card";

export default function ImportPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Import Excel
        </h1>
        <p className="text-[13px] text-muted">
          Upload an `.xlsx` workbook, map columns, preview rows, and commit in a
          single database transaction.
        </p>
      </div>

      <DashboardCard
        icon={<FileSpreadsheet className="h-4 w-4" />}
        title="Import wizard"
        subtitle="Built in Phase 2"
        footerLeft="Idempotent import with undo support"
      >
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
          Excel upload wizard will be built in Phase 2.
        </div>
      </DashboardCard>
    </div>
  );
}
