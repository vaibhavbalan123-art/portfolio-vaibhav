"use client";

/** Shared recharts building blocks with the portfolio chart styling. */

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtINR, fmtNumber, fmtPct } from "./format";

export const ACCENT = "#ef4444";
export const ACCENT_2 = "#f97316";
export const CHART_COLORS = [
  "#ef4444",
  "#f97316",
  "#10b981",
  "#f59e0b",
  "#14b8a6",
  "#a855f7",
  "#eab308",
  "#84cc16",
];

export interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

function LmTooltip({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  formatter?: (entry: TooltipEntry) => string;
  labelFormatter?: (label: string | number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="lm-tooltip">
      {label != null && (
        <p className="mb-1 font-semibold text-[var(--text-strong)]">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      )}
      <ul className="space-y-0.5">
        {payload.map((e, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: e.color }} aria-hidden="true" />
            <span>{e.name}:</span>
            <span className="font-semibold text-[var(--text-strong)]">
              {formatter ? formatter(e) : fmtNumber(Number(e.value))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const axisProps = {
  stroke: "var(--chart-axis-line)",
  tick: { fill: "var(--chart-axis-text)", fontSize: 11 },
  tickLine: false,
} as const;

export function HourlyTrendChart({
  data,
  height = 250,
}: {
  data: { label: string; orders: number; revenue: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="lmHourly" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity={0.45} />
            <stop offset="100%" stopColor={ACCENT} stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey="label" {...axisProps} interval={2} />
        <YAxis {...axisProps} />
        <Tooltip
          content={<LmTooltip formatter={(e) => `${fmtNumber(Number(e.value))} orders`} />}
        />
        <Area
          type="monotone"
          dataKey="orders"
          name="Orders"
          stroke={ACCENT}
          strokeWidth={2}
          fill="url(#lmHourly)"
          activeDot={{ r: 4, fill: ACCENT }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DailyRevenueChart({
  data,
  height = 250,
}: {
  data: { label: string; revenue: number; orders: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey="label" {...axisProps} interval={Math.max(0, Math.floor(data.length / 10) - 1)} />
        <YAxis yAxisId="l" {...axisProps} tickFormatter={(v) => fmtINR(Number(v))} />
        <YAxis yAxisId="r" orientation="right" {...axisProps} />
        <Tooltip
          content={
            <LmTooltip
              labelFormatter={(l) => String(l)}
              formatter={(e) => (e.dataKey === "revenue" ? fmtINR(Number(e.value)) : `${fmtNumber(Number(e.value))} orders`)}
            />
          }
        />
        <Bar yAxisId="l" dataKey="revenue" name="Revenue" fill={ACCENT} fillOpacity={0.82} radius={[3, 3, 0, 0]} maxBarSize={26} />
        <Line yAxisId="r" type="monotone" dataKey="orders" name="Orders" stroke={ACCENT_2} strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({
  data,
  height = 250,
  valueFormatter = (v: number) => fmtNumber(v),
}: {
  data: { name: string; value: number; color: string }[];
  height?: number;
  valueFormatter?: (v: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius="58%"
          outerRadius="86%"
          paddingAngle={2}
          stroke="var(--page-bg)"
          strokeWidth={2}
        >
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
        </Pie>
        <Tooltip content={<LmTooltip formatter={(e) => valueFormatter(Number(e.value))} />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function HorizontalBarChart({
  data,
  height = 250,
  color = ACCENT_2,
  valueFormatter = (v: number) => fmtNumber(v),
  nameKey,
  valueKey,
}: {
  data: Record<string, unknown>[];
  height?: number;
  color?: string;
  valueFormatter?: (v: number) => string;
  nameKey: string;
  valueKey?: string;
}) {
  const vk = valueKey ?? "count";
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 0 }}>
        <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
        <XAxis type="number" {...axisProps} tickFormatter={(v) => valueFormatter(Number(v))} />
        <YAxis type="category" dataKey={nameKey} width={150} {...axisProps} />
        <Tooltip content={<LmTooltip formatter={(e) => valueFormatter(Number(e.value))} />} cursor={{ fill: "var(--surface-soft)" }} />
        <Bar dataKey={vk} fill={color} radius={[0, 4, 4, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleBarChart({
  data,
  dataKey,
  nameKey,
  height = 250,
  color = ACCENT,
  valueFormatter = (v: number) => fmtNumber(v),
  verticalLabels,
}: {
  data: Record<string, unknown>[];
  dataKey: string;
  nameKey: string;
  height?: number;
  color?: string;
  valueFormatter?: (v: number) => string;
  verticalLabels?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey={nameKey} {...axisProps} angle={verticalLabels ? -28 : 0} textAnchor={verticalLabels ? "end" : "middle"} height={verticalLabels ? 74 : 30} interval={0} tick={{ fill: "var(--chart-axis-text)", fontSize: verticalLabels ? 10 : 11 }} />
        <YAxis {...axisProps} tickFormatter={(v) => valueFormatter(Number(v))} />
        <Tooltip content={<LmTooltip formatter={(e) => valueFormatter(Number(e.value))} />} cursor={{ fill: "var(--surface-soft)" }} />
        <Bar dataKey={dataKey} fill={color} radius={[3, 3, 0, 0]} maxBarSize={38} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StackedSlaChart({
  data,
  height = 260,
}: {
  data: { hub: string; onTime: number; breached: number; breachRatePct: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey="hub" {...axisProps} angle={-22} textAnchor="end" height={78} interval={0} tick={{ fill: "var(--chart-axis-text)", fontSize: 10 }} />
        <YAxis {...axisProps} />
        <Tooltip
          content={<LmTooltip formatter={(e) => `${fmtNumber(Number(e.value))} orders`} />}
          cursor={{ fill: "var(--surface-soft)" }}
        />
        <Bar dataKey="onTime" name="On time" stackId="sla" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={44} />
        <Bar dataKey="breached" name="Breached" stackId="sla" fill={ACCENT} radius={[3, 3, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function UtilizationBar({ pct, color }: { pct: number; color?: string }) {
  const c = color ?? (pct >= 90 ? "#ef4444" : pct >= 60 ? "#f59e0b" : "#10b981");
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--inset)" }} role="presentation">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: c }}
      />
    </div>
  );
}

export const pctFmt = fmtPct;
