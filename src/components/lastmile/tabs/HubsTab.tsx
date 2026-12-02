"use client";

/**
 * HUBS & ZONES tab — fulfilment hub scorecard, hub-level performance charts
 * and zone-wise delivery performance (compact cards + comparison charts).
 */

import * as React from "react";
import { useHubs } from "../api";
import type { HubMetrics, ZoneMetrics } from "../api-types";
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
import { ACCENT, ACCENT_2, SimpleBarChart } from "../charts";
import { fmtINR, fmtMinutes, fmtNumber, fmtPct } from "../format";

const GOOD = "#34d399"; // emerald — best value
const BAD = "#f87171"; // red — worst value
const WARN = "#fbbf24"; // amber — pending marker / attention
const SLA_GREEN = "#10b981"; // positive-metric chart color
const DIM = "#a1a1aa"; // neutral zinc for zero-value chips

/* -------------------------------------------------------------------------- */
/* helpers                                                                    */
/* -------------------------------------------------------------------------- */

interface Extent {
  min: number;
  max: number;
}

function extentOf(values: number[]): Extent {
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Emerald text for the best value, red for the worst, neutral in between. */
function bestWorstStyle(
  value: number,
  best: number,
  worst: number
): React.CSSProperties | undefined {
  if (best === worst) return undefined;
  if (value === best) return { color: GOOD, backgroundColor: `${GOOD}14` };
  if (value === worst) return { color: BAD, backgroundColor: `${BAD}14` };
  return undefined;
}

function tinted(value: number, best: number, worst: number, text: string): React.ReactNode {
  const style = bestWorstStyle(value, best, worst);
  if (!style) return text;
  return (
    <span className="inline-flex rounded-md px-1.5 py-0.5 font-semibold" style={style}>
      {text}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* hub scorecard table                                                        */
/* -------------------------------------------------------------------------- */

function HubTable({ hubs }: { hubs: HubMetrics[] }) {
  const rows = React.useMemo(
    () => [...hubs].sort((a, b) => b.ordersReceived - a.ordersReceived),
    [hubs]
  );

  const sla = React.useMemo(() => extentOf(hubs.map((h) => h.slaCompliancePct)), [hubs]);
  const proc = React.useMemo(
    () => extentOf(hubs.map((h) => h.avgProcessingMinutes)),
    [hubs]
  );
  const cancel = React.useMemo(
    () => extentOf(hubs.map((h) => h.cancellationRatePct)),
    [hubs]
  );

  const thNum = "text-right!";
  const tdNum = "text-right!";

  return (
    <div className="lm-scroll overflow-x-auto">
      <table className="lm-table min-w-[900px]" aria-label="Hub scorecard">
        <thead>
          <tr>
            <th scope="col">Hub</th>
            <th scope="col" className={thNum}>
              Staff
            </th>
            <th scope="col" className={thNum}>
              Received
            </th>
            <th scope="col" className={thNum}>
              Processed
            </th>
            <th scope="col" className={thNum}>
              Pending
            </th>
            <th scope="col" className={thNum}>
              Delivered
            </th>
            <th scope="col" className={thNum}>
              Cancelled
            </th>
            <th scope="col" className={thNum}>
              Avg Processing
            </th>
            <th scope="col" className={thNum}>
              SLA %
            </th>
            <th scope="col" className={thNum}>
              Cancellation %
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.id}>
              <td>
                <span className="font-medium text-[var(--text-bright)]">{h.name}</span>
                <span className="ml-1.5 text-[10px] text-[var(--text-dim)]">{h.city}</span>
              </td>
              <td className={tdNum}>{fmtNumber(h.staffCount)}</td>
              <td className={`${tdNum} font-medium text-[var(--text-bright)]`}>
                {fmtNumber(h.ordersReceived)}
              </td>
              <td className={tdNum}>{fmtNumber(h.ordersProcessed)}</td>
              <td className={tdNum}>
                <span className="inline-flex items-center gap-1.5">
                  {h.pendingOrders > 0 ? (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ background: WARN }}
                      aria-hidden="true"
                    />
                  ) : null}
                  {fmtNumber(h.pendingOrders)}
                </span>
              </td>
              <td className={tdNum}>{fmtNumber(h.deliveredOrders)}</td>
              <td className={tdNum}>{fmtNumber(h.cancelledOrders)}</td>
              <td className={tdNum}>
                {/* lower is better */}
                {tinted(h.avgProcessingMinutes, proc.min, proc.max, fmtMinutes(h.avgProcessingMinutes))}
              </td>
              <td className={tdNum}>
                {/* higher is better */}
                {tinted(h.slaCompliancePct, sla.max, sla.min, fmtPct(h.slaCompliancePct))}
              </td>
              <td className={tdNum}>
                {/* lower is better */}
                {tinted(h.cancellationRatePct, cancel.min, cancel.max, fmtPct(h.cancellationRatePct))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* zone card                                                                  */
/* -------------------------------------------------------------------------- */

function ZoneStatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-[var(--text-dim)]">{label}</dt>
      <dd className="font-medium tabular-nums text-[var(--text-mid)]">{value}</dd>
    </div>
  );
}

function ZoneCard({ zone }: { zone: ZoneMetrics }) {
  const onTimeColor = zone.onTimePct >= 90 ? GOOD : zone.onTimePct >= 80 ? WARN : BAD;
  return (
    <LmCard className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-semibold text-[var(--text-strong)]">
          {zone.name}
        </p>
        <span
          className="shrink-0 text-base font-bold tabular-nums"
          style={{ color: onTimeColor }}
          title="On-time delivery rate"
        >
          {fmtPct(zone.onTimePct)}
        </span>
      </div>

      <dl className="mt-3 space-y-1.5 text-xs">
        <ZoneStatRow label="Orders" value={fmtNumber(zone.orders)} />
        <ZoneStatRow label="Delivered" value={fmtNumber(zone.delivered)} />
        <ZoneStatRow label="Cancelled" value={fmtNumber(zone.cancelled)} />
        <ZoneStatRow label="Failed" value={fmtNumber(zone.failed)} />
        <ZoneStatRow label="Avg delivery" value={fmtMinutes(zone.avgDeliveryMinutes)} />
        <ZoneStatRow label="Revenue" value={fmtINR(zone.revenue)} />
      </dl>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="lm-badge" style={{ background: `${GOOD}1a`, color: GOOD }}>
          {fmtNumber(zone.activeRiders)} active
        </span>
        <span
          className="lm-badge"
          style={{
            background: zone.unassigned > 0 ? `${WARN}1a` : `${DIM}1a`,
            color: zone.unassigned > 0 ? WARN : DIM,
          }}
        >
          {fmtNumber(zone.unassigned)} unassigned
        </span>
      </div>
    </LmCard>
  );
}

/* -------------------------------------------------------------------------- */
/* main tab                                                                   */
/* -------------------------------------------------------------------------- */

export function HubsTab() {
  const f = useApiFilters();
  const { data, isPending, isError, error, refetch } = useHubs(f);

  const hubs = data?.hubs ?? [];
  const zones = data?.zones ?? [];

  // Derived rows depend on the query payload identity (`data`), not the
  // per-render `?? []` fallback arrays, so the memos stay referentially stable.
  const receivedRows = React.useMemo(
    () =>
      (data?.hubs ?? [])
        .map((h) => ({ name: h.name.replace(" Hub", ""), value: h.ordersReceived }))
        .sort((a, b) => b.value - a.value),
    [data]
  );
  const slaRows = React.useMemo(
    () => (data?.hubs ?? []).map((h) => ({ name: h.name.replace(" Hub", ""), value: h.slaCompliancePct })).sort((a, b) => b.value - a.value),
    [data]
  );
  const cancelRows = React.useMemo(
    () =>
      (data?.hubs ?? [])
        .map((h) => ({ name: h.name.replace(" Hub", ""), value: h.cancellationRatePct }))
        .sort((a, b) => b.value - a.value),
    [data]
  );
  const procRows = React.useMemo(
    () =>
      (data?.hubs ?? [])
        .map((h) => ({ name: h.name.replace(" Hub", ""), value: h.avgProcessingMinutes }))
        .sort((a, b) => b.value - a.value),
    [data]
  );
  const zoneOnTimeRows = React.useMemo(
    () => (data?.zones ?? []).map((z) => ({ name: z.name, value: z.onTimePct })).sort((a, b) => b.value - a.value),
    [data]
  );
  const zoneAvgRows = React.useMemo(
    () =>
      (data?.zones ?? [])
        .map((z) => ({ name: z.name, value: z.avgDeliveryMinutes }))
        .sort((a, b) => b.value - a.value),
    [data]
  );

  const scorecardHeader = (
    <header className="mb-4">
      <h3 className="text-sm font-semibold text-[var(--text-strong)]">Hub scorecard</h3>
      <p className="mt-0.5 text-xs text-[var(--text-dim)]">
        Sorted by orders received — best and worst values highlighted
      </p>
    </header>
  );

  return (
    <div className="lm-rise">
      <SectionHeader
        eyebrow="Fulfilment Network"
        title="Hub performance"
        desc="Processing throughput, SLA compliance and cancellation behaviour for every hub in the network, plus zone-level delivery performance."
      />

      {isError ? (
        <ErrorState
          message={error?.message ?? "Failed to load hub metrics."}
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <div className="space-y-6">
          <LmCard>
            {scorecardHeader}
            <LoadingBlock rows={8} />
          </LmCard>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <ChartCard title="Orders received by hub">
              <ChartSkeleton height={240} />
            </ChartCard>
            <ChartCard title="SLA compliance by hub">
              <ChartSkeleton height={240} />
            </ChartCard>
            <ChartCard title="Cancellation rate by hub">
              <ChartSkeleton height={240} />
            </ChartCard>
            <ChartCard title="Avg processing time by hub">
              <ChartSkeleton height={240} />
            </ChartCard>
          </div>
          <section aria-label="Zone-wise delivery performance">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-[var(--accent-2)]" aria-hidden="true" />
              <h3 className="text-base font-semibold text-[var(--text-strong)]">
                Zone-wise delivery performance
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="lm-skeleton h-[220px]" />
              ))}
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <ChartCard title="Delivery performance by zone">
                <ChartSkeleton height={240} />
              </ChartCard>
              <ChartCard title="Avg delivery time by zone">
                <ChartSkeleton height={240} />
              </ChartCard>
            </div>
          </section>
        </div>
      ) : hubs.length === 0 ? (
        <EmptyState
          title="No hub activity in this window"
          hint="Try widening the date range or clearing the active hub, zone and status filters."
        />
      ) : (
        <>
          {/* ----------------------------- scorecard ----------------------------- */}
          <LmCard>
            {scorecardHeader}
            <HubTable hubs={hubs} />
          </LmCard>

          {/* ------------------------------ charts ------------------------------- */}
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <ChartCard title="Orders received by hub" subtitle="Incoming order volume">
              <SimpleBarChart
                data={receivedRows}
                nameKey="name"
                dataKey="value"
                verticalLabels
                height={240}
              />
            </ChartCard>
            <ChartCard title="SLA compliance by hub" subtitle="Target ≥ 90%">
              <SimpleBarChart
                data={slaRows}
                nameKey="name"
                dataKey="value"
                color={SLA_GREEN}
                valueFormatter={fmtPct}
                verticalLabels
                height={240}
              />
            </ChartCard>
            <ChartCard title="Cancellation rate by hub" subtitle="Warning ≥ 8% · Critical ≥ 12%">
              <SimpleBarChart
                data={cancelRows}
                nameKey="name"
                dataKey="value"
                color={ACCENT}
                valueFormatter={fmtPct}
                verticalLabels
                height={240}
              />
            </ChartCard>
            <ChartCard title="Avg processing time by hub" subtitle="Placed → Ready for dispatch">
              <SimpleBarChart
                data={procRows}
                nameKey="name"
                dataKey="value"
                color={ACCENT_2}
                valueFormatter={fmtMinutes}
                verticalLabels
                height={240}
              />
            </ChartCard>
          </div>

          {/* ------------------------------- zones -------------------------------- */}
          {zones.length > 0 ? (
            <section aria-label="Zone-wise delivery performance" className="mt-8">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[var(--accent-2)]" aria-hidden="true" />
                <h3 className="text-base font-semibold text-[var(--text-strong)]">
                  Zone-wise delivery performance
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {zones.map((z) => (
                  <ZoneCard key={z.id} zone={z} />
                ))}
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <ChartCard title="Delivery performance by zone" subtitle="On-time delivery rate">
                  <SimpleBarChart
                    data={zoneOnTimeRows}
                    nameKey="name"
                    dataKey="value"
                    color={SLA_GREEN}
                    valueFormatter={fmtPct}
                    height={240}
                  />
                </ChartCard>
                <ChartCard title="Avg delivery time by zone" subtitle="Dispatch → doorstep">
                  <SimpleBarChart
                    data={zoneAvgRows}
                    nameKey="name"
                    dataKey="value"
                    color={ACCENT_2}
                    valueFormatter={fmtMinutes}
                    height={240}
                  />
                </ChartCard>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

export default HubsTab;
