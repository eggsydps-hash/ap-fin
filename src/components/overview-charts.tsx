"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { Currency } from "@/db/schema";
import type {
  ClientRankingRow,
  ShareSlice,
  TimeSeriesPoint,
} from "@/lib/analytics";
import { formatMoney } from "@/lib/money";

function formatCompactAxis(value: number, currency: Currency): string {
  if (currency === "VND") {
    const abs = Math.abs(value);
    if (abs >= 1_000_000) return `${Math.round((value / 1_000_000) * 10) / 10}M`;
    if (abs >= 1_000) return `${Math.round(value / 1_000)}k`;
    return String(Math.round(value));
  }
  const dollars = value / 100;
  if (Math.abs(dollars) >= 1_000) {
    return `$${Math.round((dollars / 1_000) * 10) / 10}k`;
  }
  return `$${Math.round(dollars)}`;
}

function truncateLabel(label: string, max = 10): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1)}…`;
}

function ChartTooltipBox({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{
    name?: string | number;
    value?: string | number | ReadonlyArray<string | number>;
    payload?: { sharePct?: number; paymentCount?: number };
  }>;
  label?: string | number;
  currency: Currency;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  if (!item) return null;
  const rawVal = typeof item.value === "number" ? item.value : Number(item.value ?? 0);
  const title = label !== undefined && label !== "" ? String(label) : String(item.name ?? "");
  const sharePct = item.payload?.sharePct;
  const paymentCount = item.payload?.paymentCount;

  return (
    <div className="rounded-xl border border-border bg-background px-3 py-2 text-[12px] shadow-sm">
      <p className="font-medium text-foreground">{title}</p>
      <p className="tabular-nums mt-0.5 font-semibold text-foreground">
        {formatMoney(Number.isFinite(rawVal) ? rawVal : 0, currency)}
      </p>
      {typeof sharePct === "number" ? (
        <p className="tabular-nums text-[11px] text-muted">{sharePct.toFixed(1)}% share</p>
      ) : null}
      {typeof paymentCount === "number" ? (
        <p className="tabular-nums text-[11px] text-muted">
          {paymentCount} payment{paymentCount === 1 ? "" : "s"}
        </p>
      ) : null}
    </div>
  );
}

export function ClientIncomeBarChart({
  data,
  currency,
}: {
  data: ClientRankingRow[];
  currency: Currency;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
        No payments received in this period.
      </div>
    );
  }

  const chartData = data.map((row) => ({
    name: row.name,
    shortName: truncateLabel(row.name, 9),
    receivedMinor: row.receivedMinor,
    sharePct: row.sharePct,
    paymentCount: row.paymentCount,
    fill: row.color,
  }));

  return (
    <div className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={chartData}
          margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#E7E5E4"
          />
          <XAxis
            dataKey="shortName"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "#737373" }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={52}
            tick={{ fontSize: 11, fill: "#737373" }}
            tickFormatter={(v: number) => formatCompactAxis(v, currency)}
          />
          <Tooltip
            cursor={{ fill: "#F5F5F4" }}
            content={(props: TooltipContentProps) => {
              const first = props.payload?.[0];
              const fullName =
                first &&
                typeof first.payload === "object" &&
                first.payload !== null &&
                "name" in first.payload
                  ? String((first.payload as { name: unknown }).name)
                  : props.label;
              return (
                <ChartTooltipBox
                  active={props.active}
                  payload={props.payload}
                  label={fullName}
                  currency={currency}
                />
              );
            }}
          />
          <Bar
            dataKey="receivedMinor"
            radius={[6, 6, 0, 0]}
            maxBarSize={44}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function IncomeOverTimeChart({
  data,
  currency,
}: {
  data: TimeSeriesPoint[];
  currency: Currency;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
        No payment trend data for this period.
      </div>
    );
  }

  return (
    <div className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart
          data={data}
          margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#E7E5E4"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "#737373" }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={52}
            tick={{ fontSize: 11, fill: "#737373" }}
            tickFormatter={(v: number) => formatCompactAxis(v, currency)}
          />
          <Tooltip
            content={(props: TooltipContentProps) => (
              <ChartTooltipBox
                active={props.active}
                payload={props.payload}
                label={props.label}
                currency={currency}
              />
            )}
          />
          <Line
            type="monotone"
            dataKey="amountMinor"
            stroke="#22C55E"
            strokeWidth={2}
            dot={{ r: 3, fill: "#22C55E", strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "#171717", strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function IncomeShareDonut({
  data,
  currency,
}: {
  data: ShareSlice[];
  currency: Currency;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/60 text-[13px] text-muted">
        No received income to break down yet.
      </div>
    );
  }

  const chartData = data.map((slice) => ({
    name: slice.name,
    valueMinor: slice.valueMinor,
    sharePct: slice.sharePct,
    fill: slice.color,
  }));

  return (
    <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[190px_1fr]">
      <div className="mx-auto h-48 w-full max-w-[190px] min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart>
            <Pie
              data={chartData}
              dataKey="valueMinor"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="58%"
              outerRadius="86%"
              paddingAngle={2}
              stroke="#FFFFFF"
              strokeWidth={2}
            />
            <Tooltip
              content={(props: TooltipContentProps) => (
                <ChartTooltipBox
                  active={props.active}
                  payload={props.payload}
                  currency={currency}
                />
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="space-y-1.5 text-[12px]">
        {data.map((slice) => (
          <li
            key={slice.name}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              <span className="truncate font-medium text-foreground">
                {slice.name}
              </span>
            </span>
            <span className="tabular-nums shrink-0 text-muted">
              {slice.sharePct.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
