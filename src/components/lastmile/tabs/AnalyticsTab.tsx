"use client";

/**
 * Analytics tab — deep-dive visual analytics for the Last-Mile Control Centre.
 * Hourly demand, daily revenue trajectory, hub & zone comparisons, rider
 * leaderboard, SLA breach analysis and cancellation reasons. Every chart
 * re-queries /api/lastmile/analytics through the shared global filter context,
 * so all visuals react to the date window, hub, zone and status filters.
 */

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "../api";
import { useApiFilters } from "../filter-store";
import {
  ChartCard,
  ChartSkeleton,
  EmptyState,
  ErrorState,
  SectionHeader,
  STATUS_COLORS,
} from "../ui";
import {
  ACCENT,
  ACCENT_2,
  DailyRevenueChart,
  DonutChart,
  HorizontalBarChart,
  HourlyTrendChart,
  SimpleBarChart,
  StackedSlaChart,
} from "../charts";
import { fmtMinutes, fmtNumber, fmtPct } from "../format";

const TAB_DESC =
  "Hourly demand, revenue trajectory, zone & hub performance, rider leaderboard, SLA breach and cancellation analysis — all responsive to the global filters above.";

/* ---------------------------- local chart bits ----------------------------- */

/** Minimal tooltip matching the shared .lm-tooltip styling (charts.tsx keeps it private). */
interface HubTooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
}

function HubBarTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: HubTooltipEntry[];
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="lm-tooltip">
      <p className="mb-1 font-semibold text-[var(--text-strong)]">{label}</p>
      <ul className="space-y-0.5">
        {payload.map((e, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: e.color }} aria-hidden="true" />
            <span>{e.name}:</span>
            <span className="font-semibold text-[var(--text-strong)]">{fmtNumber(Number(e.value))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* Axis props pattern copied from charts.tsx (shared axisProps). */
const HUB_AXIS_PROPS = {
  stroke: "var(--chart-axis-line)",
  tick: { fill: "var(--chart-axis-text)", fontSize: 11 },
  tickLine: false,
} as const;

/**
 * Grouped delivered-vs-cancelled bars per hub. SimpleBarChart renders a single
 * series, so this card builds its own recharts BarChart with two Bar series.
 */
function HubDeliveryChart({
  data,
  height = 260,
}: {
  data: { name: string; delivered: number; cancelled: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
        <XAxis
          dataKey="name"
          {...HUB_AXIS_PROPS}
          tick={{ fill: "var(--chart-axis-text)", fontSize: 10 }}
          angle={-22}
          textAnchor="end"
          height={78}
          interval={0}
        />
        <YAxis {...HUB_AXIS_PROPS} allowDecimals={false} />
        <Tooltip content={<HubBarTooltip />} cursor={{ fill: "var(--surface-soft)" }} />
        <Bar dataKey="delivered" name="Delivered" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={38} />
        <Bar dataKey="cancelled" name="Cancelled" fill={ACCENT} radius={[3, 3, 0, 0]} maxBarSize={38} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartNote({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-center text-xs text-[var(--text-dim)]">{children}</p>;
}

/* ------------------------------- component --------------------------------- */

function AnalyticsTab() {
  const f = useApiFilters();
  const { data, isPending, isError, error, refetch } = useAnalytics(f);

  const statusSlices = React.useMemo(
    () =>
      (data?.statusDistribution ?? [])
        .filter((s) => s.count > 0)
        .map((s) => ({ name: s.label, value: s.count, color: STATUS_COLORS[s.status].fg })),
    [data]
  );

  const hubCompare = React.useMemo(
    () =>
      (data?.hubs ?? []).map((h) => ({
        name: h.name.replace(" Hub", ""),
        delivered: h.deliveredOrders,
        cancelled: h.cancelledOrders,
      })),
    [data]
  );

  if (isError) {
    return (
      <section aria-label="Deep-dive analytics">
        <SectionHeader eyebrow="Deep-Dive Analytics" title="Visual analytics" desc={TAB_DESC} />
        <ErrorState
          message={error instanceof Error ? error.message : "Failed to load analytics"}
          onRetry={() => refetch()}
        />
      </section>
    );
  }

  if (!isPending && data && data.daily.length === 0) {
    return (
      <section aria-label="Deep-dive analytics">
        <SectionHeader eyebrow="Deep-Dive Analytics" title="Visual analytics" desc={TAB_DESC} />
        <EmptyState
          title="No data in this window"
          hint="Try widening the date range or clearing the hub, zone and status filters."
        />
      </section>
    );
  }

  return (
    <section aria-label="Deep-dive analytics">
      <SectionHeader eyebrow="Deep-Dive Analytics" title="Visual analytics" desc={TAB_DESC} />

      {/* ------------------------------- row 1 ------------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Hourly order trend"
          subtitle="Orders placed by IST hour"
          className="lg:col-span-2"
        >
          {data ? <HourlyTrendChart data={data.hourly} height={260} /> : <ChartSkeleton height={260} />}
        </ChartCard>

        <ChartCard
          title="Delivery status distribution"
          subtitle="Share of orders by current status"
        >
          {data ? (
            statusSlices.length ? (
              <>
                <DonutChart data={statusSlices} />
                <div
                  className="lm-scroll mt-3 max-h-44 space-y-1.5 overflow-y-auto pr-1"
                  aria-label="Status distribution legend"
                >
                  {statusSlices.map((s) => (
                    <div key={s.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: s.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate text-[var(--text-soft)]">{s.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-[var(--text-strong)]">
                        {fmtNumber(s.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <ChartNote>No orders match the current filters.</ChartNote>
            )
          ) : (
            <ChartSkeleton height={250} />
          )}
        </ChartCard>
      </div>

      {/* ------------------------------- row 2 ------------------------------- */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Daily revenue & orders"
          subtitle="Revenue recognised on delivered orders"
        >
          {data ? <DailyRevenueChart data={data.daily} height={260} /> : <ChartSkeleton height={260} />}
        </ChartCard>

        <ChartCard
          title="SLA breach analysis by hub"
          subtitle="On-time vs breached deliveries"
        >
          {data ? <StackedSlaChart data={data.slaBreaches} height={260} /> : <ChartSkeleton height={260} />}
        </ChartCard>
      </div>

      {/* ------------------------------- row 3 ------------------------------- */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Hub comparison — delivered vs cancelled"
          subtitle="Order outcomes per fulfilment hub"
        >
          {data ? (
            hubCompare.length ? (
              <HubDeliveryChart data={hubCompare} height={260} />
            ) : (
              <ChartNote>No hub data for this window.</ChartNote>
            )
          ) : (
            <ChartSkeleton height={260} />
          )}
        </ChartCard>

        <ChartCard
          title="Zone-wise delivery performance"
          subtitle="On-time rate and average delivery time by zone"
        >
          {data ? (
            data.zones.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                    On-time delivery %
                  </p>
                  <SimpleBarChart
                    data={data.zones.map((z) => ({ name: z.name, value: z.onTimePct }))}
                    dataKey="value"
                    nameKey="name"
                    height={200}
                    color="#10b981"
                    valueFormatter={(v) => fmtPct(v, 0)}
                    verticalLabels
                  />
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                    Avg delivery time
                  </p>
                  <SimpleBarChart
                    data={data.zones.map((z) => ({ name: z.name, value: z.avgDeliveryMinutes }))}
                    dataKey="value"
                    nameKey="name"
                    height={200}
                    color={ACCENT_2}
                    valueFormatter={(v) => fmtMinutes(v)}
                    verticalLabels
                  />
                </div>
              </div>
            ) : (
              <ChartNote>No zone data for this window.</ChartNote>
            )
          ) : (
            <ChartSkeleton height={200} />
          )}
        </ChartCard>
      </div>

      {/* ------------------------------- row 4 ------------------------------- */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Rider leaderboard — deliveries (top 10)"
          subtitle="Most deliveries completed in the selected window"
        >
          {data ? (
            data.leaderboard.length ? (
              <HorizontalBarChart
                data={data.leaderboard.slice(0, 10).map((r) => ({ name: r.rider, deliveries: r.deliveries }))}
                nameKey="name"
                valueKey="deliveries"
                height={300}
              />
            ) : (
              <ChartNote>No rider activity in this window.</ChartNote>
            )
          ) : (
            <ChartSkeleton height={300} />
          )}
        </ChartCard>

        <ChartCard
          title="Cancellation reason analysis"
          subtitle="Share of cancelled orders by reason"
        >
          {data ? (
            data.cancellationReasons.length ? (
              <>
                <HorizontalBarChart
                  data={data.cancellationReasons.map((c) => ({ name: c.reason, count: c.count }))}
                  nameKey="name"
                  valueKey="count"
                  color={ACCENT}
                  height={300}
                />
                <div
                  className="mt-3 flex flex-wrap gap-1.5"
                  aria-label="Top cancellation reasons"
                >
                  {data.cancellationReasons.slice(0, 3).map((c, i) => (
                    <span
                      key={c.reason}
                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium"
                      style={{
                        borderColor: "var(--line)",
                        background: "var(--surface-soft)",
                        color: "var(--text-mid)",
                      }}
                    >
                      <span className="font-bold text-[var(--accent)]">#{i + 1}</span>
                      <span className="max-w-40 truncate">{c.reason}</span>
                      <span className="tabular-nums text-[var(--text-dim)]">{fmtPct(c.pct)}</span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <ChartNote>No cancellations recorded in this window.</ChartNote>
            )
          ) : (
            <ChartSkeleton height={300} />
          )}
        </ChartCard>
      </div>

      {/* ------------------------------- row 5 ------------------------------- */}
      <ChartCard
        className="mt-4"
        title="Hub scorecard metrics"
        subtitle="Throughput, processing speed, SLA compliance and cancellations per hub"
      >
        {data ? (
          data.hubs.length ? (
            <div className="lm-scroll overflow-x-auto">
              <table className="lm-table">
                <thead>
                  <tr>
                    <th scope="col">Hub</th>
                    <th scope="col" className="text-right">Orders received</th>
                    <th scope="col" className="text-right">Delivered</th>
                    <th scope="col" className="text-right">Pending</th>
                    <th scope="col" className="text-right">Avg processing</th>
                    <th scope="col" className="text-right">SLA %</th>
                    <th scope="col" className="text-right">Cancellation %</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hubs.map((h) => (
                    <tr key={h.id}>
                      <td>
                        <span className="font-medium text-[var(--text-strong)]">{h.name}</span>
                        <span className="ml-1.5 text-[10px] text-[var(--text-dim)]">{h.city}</span>
                      </td>
                      <td className="text-right">{fmtNumber(h.ordersReceived)}</td>
                      <td className="text-right">{fmtNumber(h.deliveredOrders)}</td>
                      <td className="text-right">{fmtNumber(h.pendingOrders)}</td>
                      <td className="text-right">{fmtMinutes(h.avgProcessingMinutes)}</td>
                      <td className="text-right">
                        <span
                          style={{
                            color:
                              h.slaCompliancePct >= 90
                                ? "#34d399"
                                : h.slaCompliancePct >= 75
                                  ? "#fbbf24"
                                  : "#f87171",
                          }}
                        >
                          {fmtPct(h.slaCompliancePct, 1)}
                        </span>
                      </td>
                      <td className="text-right">{fmtPct(h.cancellationRatePct, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ChartNote>No hub data for this window.</ChartNote>
          )
        ) : (
          <ChartSkeleton height={220} />
        )}
      </ChartCard>
    </section>
  );
}

export default AnalyticsTab;
export { AnalyticsTab };
