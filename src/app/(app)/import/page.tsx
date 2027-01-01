import { ImportTabs } from "@/components/import-tabs";

export default function ImportPage() {
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-foreground">
          Import
        </h1>
        <p className="text-[13px] text-muted">
          Upload an Excel jobs workbook (`.xlsx`) or reconcile payments from a
          PayPal CSR activity report (`.csv`).
        </p>
      </div>

      <ImportTabs />
    </div>
  );
}
