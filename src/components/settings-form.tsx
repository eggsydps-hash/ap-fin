"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { CURRENCIES, type Currency } from "@/db/schema";

interface SettingsFormProps {
  initial: {
    workspaceName: string;
    baseCurrency: Currency;
    defaultPaymentTermsDays: number;
    defaultUsdRate: number;
  };
  dbConfigured: boolean;
}

export function SettingsForm({ initial, dbConfigured }: SettingsFormProps) {
  const router = useRouter();
  const [workspaceName, setWorkspaceName] = useState(initial.workspaceName);
  const [baseCurrency, setBaseCurrency] = useState<Currency>(initial.baseCurrency);
  const [defaultPaymentTermsDays, setDefaultPaymentTermsDays] = useState(
    String(initial.defaultPaymentTermsDays),
  );
  const [defaultUsdRate, setDefaultUsdRate] = useState(
    String(initial.defaultUsdRate),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceName,
          baseCurrency,
          defaultPaymentTermsDays: Math.max(
            0,
            Math.round(Number(defaultPaymentTermsDays) || 14),
          ),
          defaultUsdRate: Math.max(
            1,
            Math.round(Number(defaultUsdRate) || 25000),
          ),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save settings.");
        return;
      }
      setSaved(true);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
      <div className="space-y-1">
        <label className="text-[12px] font-medium">Workspace name</label>
        <input
          required
          value={workspaceName}
          onChange={(e) => setWorkspaceName(e.target.value)}
          className="h-9 w-full rounded-lg border border-border px-3 text-[13px]"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <label className="text-[12px] font-medium">Base currency</label>
          <select
            value={baseCurrency}
            onChange={(e) => setBaseCurrency(e.target.value as Currency)}
            className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px]"
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[12px] font-medium">Payment terms (days)</label>
          <input
            type="number"
            min={0}
            max={365}
            value={defaultPaymentTermsDays}
            onChange={(e) => setDefaultPaymentTermsDays(e.target.value)}
            className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[12px] font-medium">Default USD → VND</label>
          <input
            type="number"
            min={1}
            value={defaultUsdRate}
            onChange={(e) => setDefaultUsdRate(e.target.value)}
            className="tabular-nums h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
          />
        </div>
      </div>

      {error ? (
        <p className="rounded-lg bg-negative/5 px-3 py-2 text-[12px] text-negative">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={saving || !dbConfigured}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Save settings
        </button>
        {saved ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-positive">
            <Check className="h-3.5 w-3.5" />
            Saved
          </span>
        ) : null}
      </div>
    </form>
  );
}
