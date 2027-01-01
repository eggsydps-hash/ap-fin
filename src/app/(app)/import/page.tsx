import { ImportWizard } from "@/components/import-wizard";

export default function ImportPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Import Excel
        </h1>
        <p className="text-[13px] text-muted">
          Upload an `.xlsx` workbook, map columns, preview totals per currency,
          and commit in one transaction. Re-importing creates no duplicates.
        </p>
      </div>

      <ImportWizard />
    </div>
  );
}
