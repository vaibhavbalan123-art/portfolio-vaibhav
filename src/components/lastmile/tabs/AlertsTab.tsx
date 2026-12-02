"use client";

/**
 * SLA Alerts tab — exception monitoring for the Last-Mile Control Centre.
 * Severity summary tiles, data-quality validation on the simulated feed and a
 * severity-filterable live alert feed. Thresholds and severities are computed
 * server-side (/api/lastmile/alerts) and recomputed on every filter change.
 */

import * as React from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  ShieldCheck,
  Siren,
  TimerOff,
} from "lucide-react";
import { useAlerts } from "../api";
import { useApiFilters } from "../filter-store";
import {
  EmptyState,
  ErrorState,
  LmCard,
  LoadingBlock,
  SectionHeader,
  SeverityBadge,
  useNow,
} from "../ui";
import { fmtDateTime, fmtNumber, relativeMinutes } from "../format";
import type { OpsAlert, Severity } from "../api-types";

const TAB_DESC =
  "Dynamic thresholds on the live pipeline: late deliveries, unassigned orders, processing stalls, failed deliveries, hub delays, cancellation spikes and data-quality checks. Severity recomputed with every filter change.";

const SEV_COLORS: Record<Severity, { base: string; soft: string }> = {
  CRITICAL: { base: "#ef4444", soft: "#f87171" },
  WARNING: { base: "#f59e0b", soft: "#fbbf24" },
  NORMAL: { base: "#10b981", soft: "#34d399" },
};

type SevFilter = "ALL" | Severity;

function dqCountStyle(n: number): React.CSSProperties {
  return n > 0
    ? { background: "#ef44441a", color: "#f87171" }
    : { background: "#10b9811a", color: "#34d399" };
}

/* --------------------------------- tiles ----------------------------------- */

function SeverityTile({
  label,
  count,
  color,
  soft,
  icon,
}: {
  label: string;
  count: number;
  color: string;
  soft: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="lm-card p-4">
      <span
        className="flex h-8 w-8 items-center justify-center rounded-lg"
        style={{ background: `${color}1a`, color: soft }}
        aria-hidden="true"
      >
        {icon}
      </span>
      <p className="mt-3 text-2xl font-bold tabular-nums text-[var(--text-strong)]">
        {fmtNumber(count)}
      </p>
      <p className="mt-0.5 text-xs text-[var(--text-dim)]">{label}</p>
    </div>
  );
}

/* ------------------------------- alert card -------------------------------- */

function AlertCard({
  alert,
  now,
  onOpenOrder,
}: {
  alert: OpsAlert;
  now: number;
  onOpenOrder: (orderId: string) => void;
}) {
  const c = SEV_COLORS[alert.severity];
  const prettyType = alert.type.replace(/_/g, " ").toLowerCase();
  const shownIds = alert.orderIds.slice(0, 6);
  const extraIds = alert.orderIds.length - shownIds.length;

  return (
    <article
      role="listitem"
      className="space-y-2 rounded-xl border border-l-4 p-3 sm:p-4"
      style={{
        background: "var(--surface)",
        borderLeftColor: c.base,
        borderTopColor: "var(--line)",
        borderRightColor: "var(--line)",
        borderBottomColor: "var(--line)",
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={alert.severity} />
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-dim)]">
          {prettyType}
        </span>
        <span className="ml-auto text-[10px] tabular-nums text-[var(--text-dim6)]">
          {relativeMinutes(alert.at, now)}
        </span>
      </div>

      <p className="text-sm font-semibold text-[var(--text-strong)]">{alert.title}</p>
      <p className="text-xs leading-relaxed text-[var(--text-soft)]">{alert.detail}</p>

      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-mid)]"
          style={{ borderColor: "var(--line)", background: "var(--surface-soft)" }}
        >
          {alert.entity}
        </span>
        {alert.count > 0 ? (
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
            style={{ background: `${c.base}1a`, color: c.soft }}
          >
            count: {fmtNumber(alert.count)}
          </span>
        ) : null}
      </div>

      <p className="flex items-center gap-1 text-[11px] text-[var(--text-dim)]">
        <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{alert.action}</span>
      </p>

      {shownIds.length ? (
        <div className="flex flex-wrap items-center gap-1" aria-label="Affected order IDs">
          {shownIds.map((id) => (
            // Clickable chip (F-11): opens the shared order detail dialog.
            // Accessible name is the order id itself (button content).
            <button
              key={id}
              type="button"
              onClick={() => onOpenOrder(id)}
              title="Open order details"
              className="rounded bg-[var(--inset)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-mid)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-strong)]"
            >
              {id}
            </button>
          ))}
          {extraIds > 0 ? (
            <span className="text-[10px] text-[var(--text-dim6)]">+{extraIds} more</span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/* ------------------------------ main component ------------------------------ */

function AlertsTab({ onOpenOrder }: { onOpenOrder: (orderId: string) => void }) {
  const f = useApiFilters();
  const { data, isPending, isError, error, refetch, dataUpdatedAt } = useAlerts(f);
  const [sevFilter, setSevFilter] = React.useState<SevFilter>("ALL");
  // Ticking clock so relative "x m ago" timestamps stay fresh (F-15);
  // useNow owns its interval and cleans it up on unmount.
  const now = useNow(60_000);

  const alerts = React.useMemo(() => data?.alerts ?? [], [data]);
  const dq = data?.dataQuality;
  const counts = data?.counts ?? { critical: 0, warning: 0, normal: 0 };

  const liveCounts = React.useMemo(() => {
    const c: Record<Severity, number> = { CRITICAL: 0, WARNING: 0, NORMAL: 0 };
    for (const a of alerts) c[a.severity] += 1;
    return c;
  }, [alerts]);

  const filtered = React.useMemo(
    () => (sevFilter === "ALL" ? alerts : alerts.filter((a) => a.severity === sevFilter)),
    [alerts, sevFilter]
  );

  // Timestamp of the last successful fetch (TanStack Query bookkeeping).
  const refreshedAt = dataUpdatedAt;

  const sevChips: { id: SevFilter; label: string; count: number }[] = [
    { id: "ALL", label: "All", count: alerts.length },
    { id: "CRITICAL", label: "Critical", count: liveCounts.CRITICAL },
    { id: "WARNING", label: "Warning", count: liveCounts.WARNING },
    { id: "NORMAL", label: "Normal", count: liveCounts.NORMAL },
  ];

  if (isPending) {
    return (
      <section aria-label="SLA and exception monitoring">
        <SectionHeader eyebrow="SLA & Exception Monitoring" title="Operations alerts" desc={TAB_DESC} />
        <div className="grid grid-cols-3 gap-3" aria-hidden="true">
          <div className="lm-skeleton h-24" />
          <div className="lm-skeleton h-24" />
          <div className="lm-skeleton h-24" />
        </div>
        <LmCard className="mt-4">
          <LoadingBlock rows={6} />
        </LmCard>
      </section>
    );
  }

  if (isError) {
    return (
      <section aria-label="SLA and exception monitoring">
        <SectionHeader eyebrow="SLA & Exception Monitoring" title="Operations alerts" desc={TAB_DESC} />
        <ErrorState
          message={error instanceof Error ? error.message : "Failed to load alerts"}
          onRetry={() => refetch()}
        />
      </section>
    );
  }

  return (
    <section aria-label="SLA and exception monitoring">
      <SectionHeader eyebrow="SLA & Exception Monitoring" title="Operations alerts" desc={TAB_DESC} />

      {/* --------------------------- severity strip --------------------------- */}
      <div className="grid grid-cols-3 gap-3" role="group" aria-label="Alert severity summary">
        <SeverityTile
          label="Critical alerts"
          count={counts.critical}
          color="#ef4444"
          soft="#f87171"
          icon={<Siren className="h-4 w-4" />}
        />
        <SeverityTile
          label="Warning alerts"
          count={counts.warning}
          color="#f59e0b"
          soft="#fbbf24"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <SeverityTile
          label="Normal alerts"
          count={counts.normal}
          color="#10b981"
          soft="#34d399"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* ----------------------- data-quality validation ---------------------- */}
        <LmCard role="region" aria-label="Data-quality validation">
          <h3 className="text-sm font-semibold text-[var(--text-strong)]">Data-quality validation</h3>
          <p className="mt-0.5 text-xs text-[var(--text-dim)]">Ingestion checks on the simulated feed</p>

          <div className="mt-4 space-y-3">
            <div
              className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5"
              style={{ background: "var(--surface-2)", border: "1px solid var(--line-faint)" }}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Copy className="h-3.5 w-3.5 shrink-0 text-[var(--text-dim)]" aria-hidden="true" />
                <span className="min-w-0 text-xs leading-snug text-[var(--text-soft)]">
                  Duplicate records detected — excluded from KPIs
                </span>
              </span>
              {dq ? (
                <span
                  className="shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums"
                  style={dqCountStyle(dq.duplicateRecords)}
                >
                  {fmtNumber(dq.duplicateRecords)}
                </span>
              ) : null}
            </div>

            <div
              className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5"
              style={{ background: "var(--surface-2)", border: "1px solid var(--line-faint)" }}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <TimerOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-dim)]" aria-hidden="true" />
                <span className="min-w-0 text-xs leading-snug text-[var(--text-soft)]">
                  Orders with missing lifecycle timestamps
                </span>
              </span>
              {dq ? (
                <span
                  className="shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums"
                  style={dqCountStyle(dq.missingTimestampOrders)}
                >
                  {fmtNumber(dq.missingTimestampOrders)}
                </span>
              ) : null}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[var(--text-dim)]">Affected sample order IDs</p>
              {dq && dq.affectedOrdersSample.length ? (
                <div className="flex flex-wrap gap-1" aria-label="Sample of affected orders">
                  {dq.affectedOrdersSample.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onOpenOrder(id)}
                      title="Open order details"
                      className="rounded bg-[var(--inset)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-mid)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-strong)]"
                    >
                      {id}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-dim)]">No affected orders in this window.</p>
              )}
            </div>

            {dq && dq.duplicateRecords === 0 && dq.missingTimestampOrders === 0 ? (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#34d399]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Data quality clean
              </p>
            ) : null}

            <p className="text-[11px] leading-relaxed text-[var(--text-dim6)]">
              Why am I seeing this? The simulated dataset intentionally contains duplicates and missing
              timestamps to demonstrate validation.
            </p>
          </div>
        </LmCard>

        {/* ----------------------------- alert feed ----------------------------- */}
        <LmCard className="lg:col-span-2" role="region" aria-label="Live alert feed">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-strong)]">Live alert feed</h3>
              <p className="mt-0.5 text-xs text-[var(--text-dim)]">
                {filtered.length} of {alerts.length} alert{alerts.length === 1 ? "" : "s"} · grouped by
                severity
              </p>
            </div>
            <span className="text-[10px] tabular-nums text-[var(--text-dim6)]" aria-live="polite">
              Feed refreshed {fmtDateTime(refreshedAt)}
            </span>
          </div>

          <div
            className="mb-3 flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter alerts by severity"
          >
            {sevChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSevFilter(chip.id)}
                className={`lm-chip ${sevFilter === chip.id ? "is-active" : ""}`}
                aria-pressed={sevFilter === chip.id}
              >
                {chip.label}
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--inset)] px-1 text-[10px] font-bold">
                  {fmtNumber(chip.count)}
                </span>
              </button>
            ))}
          </div>

          {filtered.length ? (
            <div className="space-y-3" role="list" aria-label="Operations alerts">
              {filtered.map((a) => (
                <AlertCard key={a.id} alert={a} now={now} onOpenOrder={onOpenOrder} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No alerts for this window"
              hint="All monitored thresholds are within limits for the current filters."
              icon={<ShieldCheck className="h-7 w-7" aria-hidden="true" />}
            />
          )}
        </LmCard>
      </div>
    </section>
  );
}

export default AlertsTab;
export { AlertsTab };
