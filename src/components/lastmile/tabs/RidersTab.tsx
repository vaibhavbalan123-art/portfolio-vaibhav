"use client";

/**
 * RIDERS tab — fleet KPIs, top-10 leaderboard, full fleet table with
 * utilisation/availability and zone-wise performance charts.
 */

import * as React from "react";
import { Activity, AlertTriangle, Gauge, Package, Star, Timer } from "lucide-react";
import { useRiders } from "../api";
import type { RiderMetrics } from "../api-types";
import { useApiFilters } from "../filter-store";
import {
  ChartCard,
  ChartSkeleton,
  EmptyState,
  ErrorState,
  LmCard,
  LoadingBlock,
  SectionHeader,
} from "../ui";
import { ACCENT, ACCENT_2, HorizontalBarChart, SimpleBarChart, UtilizationBar } from "../charts";
import { fmtMinutes, fmtNumber, fmtPct } from "../format";

const GOOD = "#34d399"; // emerald
const BAD = "#f87171"; // red
const WARN = "#fbbf24"; // amber
const TEAL = "#2dd4bf";
const ORANGE = "#fb923c";
const OFF_DUTY = "#a1a1aa"; // zinc
const SLA_GREEN = "#10b981";

/* -------------------------------------------------------------------------- */
/* helpers                                                                    */
/* -------------------------------------------------------------------------- */

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

const MEDAL_COLORS = ["#eab308", "#d1d5db", "#f97316"] as const;

function RankCell({ rank }: { rank: number }) {
  const medal = rank <= 3 ? MEDAL_COLORS[rank - 1] : undefined;
  if (medal) {
    return (
      <span className="font-bold" style={{ color: medal }}>
        {ordinal(rank)}
      </span>
    );
  }
  return <span className="text-[var(--text-dim)]">{ordinal(rank)}</span>;
}

const AVAILABILITY_STYLES: Record<
  RiderMetrics["availability"],
  { bg: string; fg: string; label: string }
> = {
  AVAILABLE: { bg: `${SLA_GREEN}1a`, fg: GOOD, label: "Available" },
  ON_DELIVERY: { bg: `${ORANGE}1a`, fg: ORANGE, label: "On delivery" },
  AT_CAPACITY: { bg: `${WARN}1a`, fg: WARN, label: "At capacity" },
  OFF_DUTY: { bg: "#71717a1a", fg: OFF_DUTY, label: "Off duty" },
};

function AvailabilityBadge({ status }: { status: RiderMetrics["availability"] }) {
  const s = AVAILABILITY_STYLES[status];
  return (
    <span className="lm-badge" style={{ background: s.bg, color: s.fg }}>
      {s.label}
    </span>
  );
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1" title={`Rating ${rating.toFixed(1)} / 5`}>
      <Star
        className="h-3 w-3"
        style={{ color: WARN, fill: WARN }}
        aria-hidden="true"
      />
      <span className="tabular-nums">{rating.toFixed(1)}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* KPI tiles                                                                  */
/* -------------------------------------------------------------------------- */

interface KpiTileProps {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  color: string;
}

function KpiTile({ label, value, sub, icon, color }: KpiTileProps) {
  return (
    <div className="lm-card lm-kpi p-4">
      <div className="flex items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `${color}1a`, color }}
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
            {label}
          </p>
          <p className="truncate text-lg font-bold leading-tight text-[var(--text-strong)]">
            {value}
          </p>
          {sub ? <p className="truncate text-[10px] text-[var(--text-dim)]">{sub}</p> : null}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* main tab                                                                   */
/* -------------------------------------------------------------------------- */

export function RidersTab() {
  const f = useApiFilters();
  const { data, isPending, isError, error, refetch } = useRiders(f);

  // Referentially stable rider list — downstream memos can safely key on it.
  const riders = React.useMemo(() => data?.riders ?? [], [data]);

  /* ---- derived data (all client-side) ---- */

  const byDeliveries = React.useMemo(
    () => [...riders].sort((a, b) => b.deliveries - a.deliveries),
    [riders]
  );
  const leaderboard = React.useMemo(() => byDeliveries.slice(0, 10), [byDeliveries]);

  const kpis = React.useMemo(() => {
    const activeCount = riders.filter((r) => r.onDuty).length;
    const withDeliveries = riders.filter((r) => r.deliveries > 0);
    const avgDeliveries = withDeliveries.length
      ? withDeliveries.reduce((s, r) => s + r.deliveries, 0) / withDeliveries.length
      : 0;
    const eligible = riders.filter((r) => r.deliveries >= 5);
    const best = eligible.length
      ? eligible.reduce((a, b) => (b.onTimePct > a.onTimePct ? b : a))
      : null;
    const avgFailed = riders.length
      ? riders.reduce((s, r) => s + r.failedCount, 0) / riders.length
      : 0;
    const atCapacity = riders.filter((r) => r.availability === "AT_CAPACITY").length;
    return { activeCount, avgDeliveries, best, avgFailed, atCapacity, total: riders.length };
  }, [riders]);

  /** zoneBreakdown aggregated across all riders, weighted by deliveries. */
  const zoneOnTimeRows = React.useMemo(() => {
    const map = new Map<string, { d: number; on: number }>();
    for (const r of riders) {
      for (const zb of r.zoneBreakdown) {
        const e = map.get(zb.zone) ?? { d: 0, on: 0 };
        e.d += zb.deliveries;
        e.on += zb.onTimePct * zb.deliveries;
        map.set(zb.zone, e);
      }
    }
    return Array.from(map.entries())
      .map(([name, e]) => ({ name, value: e.d > 0 ? e.on / e.d : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [riders]);

  /** Mean avgDeliveryMinutes per primary zone (riders with deliveries only). */
  const zoneAvgRows = React.useMemo(() => {
    const map = new Map<string, { sum: number; n: number }>();
    for (const r of riders) {
      if (r.deliveries <= 0) continue;
      const e = map.get(r.zoneName) ?? { sum: 0, n: 0 };
      e.sum += r.avgDeliveryMinutes;
      e.n += 1;
      map.set(r.zoneName, e);
    }
    return Array.from(map.entries())
      .map(([name, e]) => ({ name, value: e.n > 0 ? e.sum / e.n : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [riders]);

  const topFailed = React.useMemo(
    () =>
      [...riders]
        .sort((a, b) => b.failedCount - a.failedCount)
        .slice(0, 10)
        .map((r) => ({ name: r.name, failedCount: r.failedCount })),
    [riders]
  );

  // Horizontal bar charts render the first data row at the bottom,
  // so reverse ascending slices to put the top performer on top.
  const deliveriesChartData = React.useMemo(
    () =>
      leaderboard
        .map((r) => ({ name: r.name, deliveries: r.deliveries }))
        .slice()
        .reverse(),
    [leaderboard]
  );
  const failedChartData = React.useMemo(() => topFailed.slice().reverse(), [topFailed]);

  const thNum = "text-right!";
  const tdNum = "text-right!";

  const fleetHeader = (
    <header className="mb-4">
      <h3 className="text-sm font-semibold text-[var(--text-strong)]">Full fleet</h3>
      <p className="mt-0.5 text-xs text-[var(--text-dim)]">
        {fmtNumber(riders.length)} riders · scroll for all
      </p>
    </header>
  );

  return (
    <div className="lm-rise">
      <SectionHeader
        eyebrow="Fleet Analytics"
        title="Rider performance"
        desc="Deliveries, punctuality, failures and utilisation for every rider, with zone-wise performance drill-down."
      />

      {isError ? (
        <ErrorState
          message={error?.message ?? "Failed to load rider metrics."}
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="lm-skeleton h-[72px]" />
            ))}
          </div>
          <ChartCard
            title="Rider leaderboard"
            subtitle="Top 10 by deliveries in the selected window"
          >
            <LoadingBlock rows={8} />
          </ChartCard>
          <LmCard>{fleetHeader}<LoadingBlock rows={10} /></LmCard>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <ChartCard title="Deliveries by rider (top 10)">
              <ChartSkeleton height={300} />
            </ChartCard>
            <ChartCard title="On-time % by zone (rider-delivery weighted)">
              <ChartSkeleton height={260} />
            </ChartCard>
            <ChartCard title="Avg delivery time by zone">
              <ChartSkeleton height={260} />
            </ChartCard>
            <ChartCard title="Failed deliveries by rider (top 10)">
              <ChartSkeleton height={300} />
            </ChartCard>
          </div>
        </div>
      ) : riders.length === 0 ? (
        <EmptyState
          title="No rider activity in this window"
          hint="Try widening the date range or clearing the hub, zone and status filters."
        />
      ) : (
        <>
          {/* ------------------------------ KPI row ------------------------------ */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <KpiTile
              label="Active riders"
              value={fmtNumber(kpis.activeCount)}
              sub={`of ${fmtNumber(kpis.total)} riders`}
              icon={<Activity className="h-4 w-4" />}
              color={GOOD}
            />
            <KpiTile
              label="Avg deliveries / rider"
              value={kpis.avgDeliveries.toFixed(1)}
              sub="riders with deliveries"
              icon={<Package className="h-4 w-4" />}
              color={ACCENT_2}
            />
            <KpiTile
              label="Best on-time rider"
              value={kpis.best ? kpis.best.name : "—"}
              sub={kpis.best ? fmtPct(kpis.best.onTimePct) : "min. 5 deliveries"}
              icon={<Timer className="h-4 w-4" />}
              color={TEAL}
            />
            <KpiTile
              label="Avg failed / rider"
              value={kpis.avgFailed.toFixed(1)}
              sub="all riders"
              icon={<AlertTriangle className="h-4 w-4" />}
              color={BAD}
            />
            <KpiTile
              label="Riders at capacity"
              value={fmtNumber(kpis.atCapacity)}
              sub="AT_CAPACITY status"
              icon={<Gauge className="h-4 w-4" />}
              color={WARN}
            />
          </div>

          {/* ---------------------------- leaderboard ---------------------------- */}
          <ChartCard
            className="mt-6"
            title="Rider leaderboard"
            subtitle="Top 10 by deliveries in the selected window"
          >
            <div className="lm-scroll overflow-x-auto">
              <table className="lm-table" aria-label="Rider leaderboard">
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Rider</th>
                    <th scope="col">Zone</th>
                    <th scope="col" className={thNum}>
                      Deliveries
                    </th>
                    <th scope="col" className={thNum}>
                      On-time %
                    </th>
                    <th scope="col" className={thNum}>
                      Avg delivery
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((r, i) => (
                    <tr key={r.id}>
                      <td>
                        <RankCell rank={i + 1} />
                      </td>
                      <td>
                        <span className="font-medium text-[var(--text-bright)]">{r.name}</span>
                        <span className="block text-[10px] text-[var(--text-dim)]">{r.id}</span>
                      </td>
                      <td>{r.zoneName}</td>
                      <td className={`${tdNum} font-medium text-[var(--text-bright)]`}>
                        {fmtNumber(r.deliveries)}
                      </td>
                      <td className={tdNum}>{fmtPct(r.onTimePct)}</td>
                      <td className={tdNum}>{fmtMinutes(r.avgDeliveryMinutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>

          {/* ----------------------------- full fleet ----------------------------- */}
          <LmCard className="mt-6">
            {fleetHeader}
            <div className="lm-scroll max-h-[520px] overflow-x-auto overflow-y-auto">
              {/* sticky header works here: the wrapper scrolls vertically (F-13) */}
              <table className="lm-table lm-table--sticky-head min-w-[1000px]" aria-label="Full fleet performance">
                <thead>
                  <tr>
                    <th scope="col">Rider</th>
                    <th scope="col">Hub</th>
                    <th scope="col">Primary zone</th>
                    <th scope="col">Rating</th>
                    <th scope="col" className={thNum}>
                      Deliveries
                    </th>
                    <th scope="col" className={thNum}>
                      Avg delivery
                    </th>
                    <th scope="col" className={thNum}>
                      On-time %
                    </th>
                    <th scope="col" className={thNum}>
                      Failed
                    </th>
                    <th scope="col">Utilisation</th>
                    <th scope="col">Availability</th>
                    <th scope="col">Zones</th>
                  </tr>
                </thead>
                <tbody>
                  {byDeliveries.map((r) => {
                    const offDuty = r.availability === "OFF_DUTY";
                    return (
                      <tr key={r.id} className={offDuty ? "opacity-60" : undefined}>
                        <td>
                          <span className="font-medium text-[var(--text-bright)]">{r.name}</span>
                          <span className="block text-[10px] text-[var(--text-dim)]">
                            {r.vehicle}
                          </span>
                        </td>
                        <td>{r.hubName}</td>
                        <td>{r.zoneName}</td>
                        <td>
                          <StarRating rating={r.rating} />
                        </td>
                        <td className={tdNum}>{fmtNumber(r.deliveries)}</td>
                        <td className={tdNum}>{fmtMinutes(r.avgDeliveryMinutes)}</td>
                        <td className={tdNum}>{fmtPct(r.onTimePct)}</td>
                        <td className={tdNum}>
                          <span className={r.failedCount > 0 ? "text-[#f87171]" : undefined}>
                            {fmtNumber(r.failedCount)}
                          </span>
                        </td>
                        <td>
                          <div className="flex min-w-[110px] flex-col gap-1">
                            <UtilizationBar pct={r.utilizationPct} />
                            <span className="text-[10px] tabular-nums text-[var(--text-dim)]">
                              {fmtNumber(r.activeNow)}/{fmtNumber(r.capacityPerShift)} ·{" "}
                              {fmtPct(r.utilizationPct, 0)}
                            </span>
                          </div>
                        </td>
                        <td>
                          <AvailabilityBadge status={r.availability} />
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {r.zoneBreakdown.slice(0, 2).map((zb) => (
                              <span
                                key={zb.zone}
                                className="rounded-md border px-1.5 py-0.5 text-[10px] tabular-nums"
                                style={{ borderColor: "var(--line)", color: "var(--text-mid)" }}
                              >
                                {zb.zone} · {Math.round(zb.onTimePct)}%
                              </span>
                            ))}
                            {r.zoneBreakdown.length === 0 ? (
                              <span className="text-[var(--text-dim6)]">—</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </LmCard>

          {/* ------------------------------- charts ------------------------------- */}
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <ChartCard title="Deliveries by rider (top 10)">
              <HorizontalBarChart
                data={deliveriesChartData}
                nameKey="name"
                valueKey="deliveries"
                color={ACCENT_2}
                valueFormatter={fmtNumber}
                height={300}
              />
            </ChartCard>
            <ChartCard
              title="On-time % by zone (rider-delivery weighted)"
              subtitle="Weighted by zone deliveries"
            >
              <SimpleBarChart
                data={zoneOnTimeRows}
                nameKey="name"
                dataKey="value"
                color={SLA_GREEN}
                valueFormatter={fmtPct}
                height={300}
              />
            </ChartCard>
            <ChartCard
              title="Avg delivery time by zone"
              subtitle="Mean of primary-zone riders with deliveries"
            >
              <SimpleBarChart
                data={zoneAvgRows}
                nameKey="name"
                dataKey="value"
                color={ACCENT_2}
                valueFormatter={fmtMinutes}
                height={300}
              />
            </ChartCard>
            <ChartCard title="Failed deliveries by rider (top 10)">
              <HorizontalBarChart
                data={failedChartData}
                nameKey="name"
                valueKey="failedCount"
                color={ACCENT}
                valueFormatter={fmtNumber}
                height={300}
              />
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

export default RidersTab;
