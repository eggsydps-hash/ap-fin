"use client";

import { useState } from "react";
import { ImportWizard } from "@/components/import-wizard";
import { PaypalCsvImport } from "@/components/paypal-csv-import";
import { cn } from "@/lib/utils";

export function ImportTabs() {
  const [tab, setTab] = useState<"excel" | "paypal">("excel");

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-6 border-b border-border">
        <button
          type="button"
          onClick={() => setTab("excel")}
          className={cn(
            "border-b-2 py-2.5 text-[13px] font-medium transition-colors",
            tab === "excel"
              ? "border-foreground text-foreground"
              : "border-transparent text-muted hover:text-foreground",
          )}
        >
          Excel Jobs (.xlsx)
        </button>
        <button
          type="button"
          onClick={() => setTab("paypal")}
          className={cn(
            "border-b-2 py-2.5 text-[13px] font-medium transition-colors",
            tab === "paypal"
              ? "border-foreground text-foreground"
              : "border-transparent text-muted hover:text-foreground",
          )}
        >
          PayPal CSR (.csv)
        </button>
      </div>

      {tab === "excel" ? <ImportWizard /> : <PaypalCsvImport />}
    </div>
  );
}
