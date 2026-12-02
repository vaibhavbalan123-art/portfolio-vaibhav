"use client";

/**
 * Overview tab — executive snapshot of the last-mile operation.
 * Headline KPIs, data-quality strip, hourly/daily trends, delivery status
 * mix, zone SLA performance, live alert snapshot and hub comparison.
 * All widgets react to the global filter window via useApiFilters().
 */

import * as React from "react";
import {
  Bike,
  Database,
  IndianRupee,
  PackageCheck,
  PackageOpen,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Timer,
  XCircle,
} from "lucide-react";
import { useAnalytics, useAlerts, useMeta, useSummary } from "../api";
import { useApiFilters } from "../filter-store";
import {
  ChartCard,
  ChartSkeleton,
  DeltaPill,
  EmptyState,
  ErrorState,
  LmCard,
  LoadingBlock,
  SectionHeader,
  STATUS_COLORS,
} from "../ui";
import { DailyRevenueChart, DonutChart, HourlyTrendChart, SimpleBarChart } from "../charts";
import { fmtINR, fmtMinutes, fmtNumber, fmtPct } from "../format";
import type {
  AlertsPayload,
  DatasetMeta,
  Severity,
  StatusSlice,
  SummaryKpis,
} from "../api-types";

/* ------------------------------ shared config ----------------------------- */

const SEVERITY_META: Record<Severity, { label: string; color: string }> = {
  CRITICAL: { label: "Critical", color: "#ef4444" },
  WARNING: { label: "Warning", color: "#f59e0b" },
  NORMAL: { label: "Normal", color: "#10b981" },
};

/* ------------------------------ local widgets ----------------------------- */

function KpiCard({
  icon,
  label,
  value,
  delta,
  goodWhen,
  unit,
  caption,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  delta: number | null;
  goodWhen: "up" | "down";
  /** Delta pill unit: "%" (default), "pp" for percentage points, "min" for minutes. */
  unit?: string;
  caption?: React.ReactNode;
}) {
  return (
    <div className="lm-card lm-kpi lm-rise p-4 sm:p-5">
      <span
        className="flex h-8 w-8 items-center justify-center rounded-lg"
        style={{ background: "var(--accent-soft)" }}
        aria-hidden="true"
      >
        {icon}
      </span>
      <p className="mt-3 text-[11px] uppercase tracking-wider text-[var(--text-dim)]">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-strong)] sm:text-2xl">
        {value}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <DeltaPill value={delta} goodWhen={goodWhen} unit={unit} />
        {caption != null ? (
          <span className="text-[10px] leading-snug text-[var(--text-dim)]">{caption}</span>
        ) : null}
      </div>
    </div>
  );
}

function KpiGrid({ s }: { s: SummaryKpis }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
      <KpiCard
        icon={<ShoppingCart className="h-4 w-4 text-[var(--accent)]" />}
        label="Total Orders"
        value={fmtNumber(s.totalOrders)}
        delta={s.deltas.totalOrders}
        goodWhen="up"
        caption="vs previous period"
      />
      <KpiCard
        icon={<PackageCheck className="h-4 w-4 text-[var(--accent)]" />}
        label="Delivered Orders"
        value={fmtNumber(s.deliveredOrders)}
        delta={s.deltas.deliveredOrders}
        goodWhen="up"
        caption={
          // Two related-but-distinct failure metrics, shown unambiguously (F-16):
          // failedOrders = status-based count closed as FAILED_DELIVERY;
          // failedDeliveries = journey-based count of orders with a failed attempt.
          // fmtNumber renders "—" until the backend ships failedOrders, so the
          // page never crashes mid-rollout.
          <span className="flex flex-col">
            <span>Failed orders: {fmtNumber(s.failedOrders)}</span>
            <span>{fmtNumber(s.failedDeliveries)} orders with failed attempts</span>
          </span>
        }
      />
      <KpiCard
        icon={<PackageOpen className="h-4 w-4 text-[var(--accent)]" />}
        label="Pending Orders"
        value={fmtNumber(s.pendingOrders)}
        delta={s.deltas.pendingOrders}
        goodWhen="down"
        caption="orders in active pipeline"
      />
      <KpiCard
        icon={<XCircle className="h-4 w-4 text-[var(--accent)]" />}
        label="Cancelled Orders"
        value={fmtNumber(s.cancelledOrders)}
        delta={s.deltas.cancelledOrders}
        goodWhen="down"
        caption="see reason analysis"
      />
      <KpiCard
        icon={<IndianRupee className="h-4 w-4 text-[var(--accent)]" />}
        label="Total Revenue"
        value={fmtINR(s.totalRevenue)}
        delta={s.deltas.totalRevenue}
        goodWhen="up"
        caption="delivered order value"
      />
      <KpiCard
        icon={<Receipt className="h-4 w-4 text-[var(--accent)]" />}
        label="Avg Order Value"
        value={fmtINR(s.avgOrderValue, false)}
        delta={s.deltas.avgOrderValue}
        goodWhen="up"
      />
      <KpiCard
        icon={<Timer className="h-4 w-4 text-[var(--accent)]" />}
        label="On-Time Delivery"
        value={fmtPct(s.onTimePct)}
        delta={s.deltas.onTimePct}
        goodWhen="up"
        unit="pp"
        caption={
          <span className="flex flex-col">
            <span>SLA promised met</span>
            <span>{fmtNumber(s.lateDeliveries)} late deliveries</span>
          </span>
        }
      />
      <KpiCard
        icon={<Bike className="h-4 w-4 text-[var(--accent)]" />}
        label="Avg Delivery Time"
        value={fmtMinutes(s.avgDeliveryMinutes)}
        delta={s.deltas.avgDeliveryMinutes}
        goodWhen="down"
        unit="min"
        caption="dispatch → doorstep"
      />
    </div>
  );
}

function DataQualityStrip({ s, meta }: { s: SummaryKpis; meta: DatasetMeta | null }) {
  const dirty = s.duplicateRecords + s.missingTimestampOrders > 0;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Data quality summary">
      {dirty ? (
        <>
          {s.duplicateRecords > 0 ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
              style={{ background: "#ef444414", color: "#f87171", borderColor: "#ef444440" }}
            >
              {fmtNumber(s.duplicateRecords)} duplicate records excluded
            </span>
          ) : null}
          {s.missingTimestampOrders > 0 ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
              style={{ background: "#f59e0b14", color: "#fbbf24", borderColor: "#f59e0b40" }}
            >
              {fmtNumber(s.missingTimestampOrders)} orders with missing timestamps
            </span>
          ) : null}
        </>
      ) : (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
          style={{ background: "#10b98114", color: "#34d399", borderColor: "#10b98140" }}
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Data quality: clean
        </span>
      )}
      {meta ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs text-[var(--text-dim)]">
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          {fmtNumber(meta.totalOrderRows)} order rows · {fmtNumber(meta.uniqueOrders)} unique orders
        </span>
      ) : null}
    </div>
  );
}

function StatusLegend({ slices }: { slices: StatusSlice[] }) {
  const scroll = slices.length > 6;
  return (
    <div
      className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 ${
        scroll ? "lm-scroll max-h-40 overflow-y-auto pr-1" : ""
      }`}
    >
      {slices.map((st) => {
        const color = STATUS_COLORS[st.status].fg;
        return (
          <div key={st.status} className="flex items-center gap-2 text-xs">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: color }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate text-[var(--text-mid)]">{st.label}</span>
            <span className="tabular-nums text-[var(--text-dim)]">{fmtNumber(st.count)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Loading / error / empty gate shared by every chart card. */
function ChartState({
  pending,
  error,
  retry,
  height,
  empty = false,
  children,
}: {
  pending: boolean;
  error: Error | null;
  retry: () => void;
  height: number;
  empty?: boolean;
  children: React.ReactNode;
}) {
  if (pending) return <ChartSkeleton height={height} />;
  if (error) return <ErrorState message={error.message} onRetry={retry} />;
  if (empty) {
    return (
      <EmptyState
        title="No data in this window"
        hint="Try widening the date range or clearing some filters."
      />
    );
  }
  return <>{children}</>;
}

function SlaSnapshot({ feed }: { feed: AlertsPayload }) {
  const tiles: { severity: Severity; count: number }[] = [
    { severity: "CRITICAL", count: feed.counts.critical },
    { severity: "WARNING", count: feed.counts.warning },
    { severity: "NORMAL", count: feed.counts.normal },
  ];
  const top = feed.alerts.slice(0, 4);
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {tiles.map((t) => {
          const meta = SEVERITY_META[t.severity];
          return (
            <div
              key={t.severity}
              className="rounded-xl border px-2 py-2.5 text-center sm:px-3"
              style={{ background: `${meta.color}12`, borderColor: `${meta.color}40` }}
            >
              <p className="text-lg font-bold tabular-nums sm:text-xl" style={{ color: meta.color }}>
                {fmtNumber(t.count)}
              </p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-dim)]">
                {meta.label}
              </p>
            </div>
          );
        })}
      </div>
      {top.length ? (
        <ul className="mt-4 space-y-2">
          {top.map((alert) => {
            const color = SEVERITY_META[alert.severity].color;
            return (
              <li
                key={alert.id}
                className="flex items-center gap-2.5 rounded-lg border border-[var(--line-faint)] bg-[var(--surface-soft)] px-3 py-2"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: color }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-mid)]">
                  {alert.title}
                </span>
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                  style={{ background: `${color}18`, color }}
                >
                  {fmtNumber(alert.count)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-[var(--text-dim)]">No active alerts in this window.</p>
      )}
      <p className="mt-3 text-[11px] italic text-[var(--text-dim)]">
        Switch to the SLA Alerts tab for the full feed.
      </p>
    </div>
  );
}

/* ------------------------------ main component ---------------------------- */

export default function OverviewTab() {
  const f = useApiFilters();
  const summary = useSummary(f);
  const analytics = useAnalytics(f);
  const alerts = useAlerts(f);
  const meta = useMeta();

  const s = summary.data;
  const a = analytics.data;
  const al = alerts.data;
  const m = meta.data ?? null;

  const hourlyEmpty = a ? a.hourly.every((p) => p.orders === 0) : false;
  const donutEmpty = a ? a.statusDistribution.every((d) => d.count === 0) : false;
  const dailyEmpty = a ? a.daily.length === 0 : false;
  const zoneEmpty = a ? a.zones.length === 0 : false;
  const hubEmpty = a ? a.hubs.length === 0 : false;

  const donutData = a
    ? a.statusDistribution
        .filter((d) => d.count > 0)
        .map((d) => ({ name: d.label, value: d.count, color: STATUS_COLORS[d.status].fg }))
    : [];
  const zoneData = a ? a.zones.map((z) => ({ name: z.name, value: z.onTimePct })) : [];
  const hubData = a
    ? a.hubs.map((h) => ({ name: h.name.replace(" Hub", ""), value: h.ordersReceived }))
    : [];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Executive Overview"
        title="Operations at a glance"
        desc="Live KPIs and headline trends for the selected filter window. All metrics exclude duplicate records automatically."
      />

      {/* ------------------------------ KPI row ------------------------------ */}
      <section aria-label="Headline KPIs">
        {summary.isPending ? (
          <div
            className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4"
            role="status"
            aria-label="Loading KPIs"
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="lm-card lm-kpi lm-rise p-4 sm:p-5" aria-hidden="true">
                <div className="lm-skeleton h-8 w-8 rounded-lg" />
                <div className="lm-skeleton mt-3 h-3 w-2/3" />
                <div className="lm-skeleton mt-2 h-7 w-1/2" />
                <div className="lm-skeleton mt-3 h-3.5 w-4/5" />
              </div>
            ))}
            <span className="sr-only">Loading KPIs…</span>
          </div>
        ) : summary.isError ? (
          <LmCard>
            <ErrorState message={summary.error.message} onRetry={summary.refetch} />
          </LmCard>
        ) : s ? (
          <>
            <KpiGrid s={s} />
            <DataQualityStrip s={s} meta={m} />
          </>
        ) : null}
      </section>

      {/* --------------------------- charts row 1 ---------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Hourly order trend"
          subtitle="Orders placed by hour of day (IST)"
          className="lg:col-span-2"
        >
          <ChartState
            pending={analytics.isPending}
            error={analytics.error}
            retry={analytics.refetch}
            height={260}
            empty={hourlyEmpty}
          >
            {a ? <HourlyTrendChart data={a.hourly} height={260} /> : null}
          </ChartState>
        </ChartCard>

        <ChartCard title="Delivery status distribution" subtitle="Share of orders by current status">
          <ChartState
            pending={analytics.isPending}
            error={analytics.error}
            retry={analytics.refetch}
            height={230}
            empty={donutEmpty}
          >
            {a ? <DonutChart data={donutData} height={230} /> : null}
          </ChartState>
          {a && !donutEmpty ? <StatusLegend slices={a.statusDistribution} /> : null}
        </ChartCard>
      </div>

      {/* --------------------------- charts row 2 ---------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Daily revenue & order trend"
          subtitle="Revenue recognised on delivered orders"
        >
          <ChartState
            pending={analytics.isPending}
            error={analytics.error}
            retry={analytics.refetch}
            height={250}
            empty={dailyEmpty}
          >
            {a ? <DailyRevenueChart data={a.daily} height={250} /> : null}
          </ChartState>
        </ChartCard>

        <ChartCard
          title="Zone-wise on-time performance"
          subtitle="On-time delivery rate by delivery zone"
        >
          <ChartState
            pending={analytics.isPending}
            error={analytics.error}
            retry={analytics.refetch}
            height={250}
            empty={zoneEmpty}
          >
            {a ? (
              <SimpleBarChart
                data={zoneData}
                nameKey="name"
                dataKey="value"
                color="#10b981"
                valueFormatter={(v) => fmtPct(v, 0)}
                height={250}
              />
            ) : null}
          </ChartState>
        </ChartCard>
      </div>

      {/* --------------------------- bottom row ------------------------------ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="SLA & exception snapshot" subtitle="Live monitoring from the SLA Alerts feed">
          {alerts.isPending ? (
            <LoadingBlock rows={4} />
          ) : alerts.isError ? (
            <ErrorState message={alerts.error.message} onRetry={alerts.refetch} />
          ) : al ? (
            <SlaSnapshot feed={al} />
          ) : null}
        </ChartCard>

        <ChartCard title="Hub comparison — orders received" subtitle="Orders received per hub">
          <ChartState
            pending={analytics.isPending}
            error={analytics.error}
            retry={analytics.refetch}
            height={250}
            empty={hubEmpty}
          >
            {a ? (
              <SimpleBarChart
                data={hubData}
                nameKey="name"
                dataKey="value"
                verticalLabels
                height={250}
              />
            ) : null}
          </ChartState>
        </ChartCard>
      </div>
    </div>
  );
}

export { OverviewTab };
