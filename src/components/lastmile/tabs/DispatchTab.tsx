"use client";

/**
 * Dispatch control centre — rider assignment & live operations.
 *
 * Left: unassigned queue with per-order rider assignment.
 * Centre: active deliveries with lifecycle-legal status transitions.
 * Right: zone workload mix + filterable rider availability board.
 */

import * as React from "react";
import {
  Bike,
  CheckCircle2,
  PackageOpen,
  Star,
  Truck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { DispatchBoard, OrderRow } from "../api-types";
import {
  useAssignRider,
  useChangeStatus,
  useDispatchBoard,
  useSimulateOrders,
} from "../api";
import { useApiFilters } from "../filter-store";
import {
  ChartSkeleton,
  EmptyState,
  ErrorState,
  LmCard,
  LoadingBlock,
  SectionHeader,
  Spinner,
  StatusBadge,
  useNow,
} from "../ui";
import { UtilizationBar } from "../charts";
import { fmtDateTime, fmtINR, relativeMinutes } from "../format";

/* ------------------------------- local types ------------------------------ */

type AssignMutation = ReturnType<typeof useAssignRider>;
type StatusMutation = ReturnType<typeof useChangeStatus>;
type RiderBoardEntry = DispatchBoard["riderBoard"][number];
type RiderAvailability = RiderBoardEntry["availability"];
type AvailFilterValue = "ALL" | RiderAvailability;

interface MutationResultLike {
  ok: boolean;
  error?: string;
}

interface OpState {
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  error: Error | null;
  data: MutationResultLike | undefined;
  variables: { orderId: string } | undefined;
}

/** Per-order feedback derived from a shared mutation via its `variables`. */
function opFeedback(op: OpState, orderId: string): {
  pending: boolean;
  error: string | null;
  success: boolean;
} {
  const mine = op.variables?.orderId === orderId;
  return {
    pending: op.isPending && mine,
    error: mine
      ? op.isError
        ? (op.error?.message ?? "Operation failed")
        : op.data && op.data.ok !== true
          ? (op.data.error ?? "Operation rejected")
          : null
      : null,
    success: op.isSuccess && mine && op.data?.ok === true,
  };
}

/** Ticking clock for live widgets now lives in ../ui (shared with SLA Alerts). */

/* --------------------------------- constants ------------------------------ */

const SELECT_CLASS = "h-9 w-full rounded-md border px-2 text-xs";
const SELECT_STYLE = {
  background: "var(--inset)",
  borderColor: "var(--line-strong)",
  color: "var(--text-mid)",
} as const;

const BTN_BASE =
  "inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const AVAIL_CHIPS: { id: AvailFilterValue; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "AVAILABLE", label: "Available" },
  { id: "ON_DELIVERY", label: "On delivery" },
  { id: "AT_CAPACITY", label: "At capacity" },
  { id: "OFF_DUTY", label: "Off duty" },
];

const AVAIL_STYLES: Record<RiderAvailability, { bg: string; fg: string; label: string }> = {
  AVAILABLE: { bg: "#10b9811a", fg: "#34d399", label: "Available" },
  ON_DELIVERY: { bg: "#f973161a", fg: "#fb923c", label: "On delivery" },
  AT_CAPACITY: { bg: "#f59e0b1a", fg: "#fbbf24", label: "At capacity" },
  OFF_DUTY: { bg: "#71717a1a", fg: "#a1a1aa", label: "Off duty" },
};

/* ------------------------------ small helpers ----------------------------- */

function CardHeader({
  title,
  subtitle,
  badge,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
}) {
  return (
    <header className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-[var(--text-strong)]">{title}</h3>
        <p className="mt-0.5 text-xs text-[var(--text-dim)]">{subtitle}</p>
      </div>
      {badge ? <div className="shrink-0">{badge}</div> : null}
    </header>
  );
}

function CountBadge({ n, color }: { n: number; color: string }) {
  return (
    <span className="lm-badge tabular-nums" style={{ background: `${color}1a`, color }}>
      {n}
    </span>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="lm-card lm-kpi">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--text-strong)]">
            {value}
          </p>
        </div>
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `${color}1a`, color }}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

/* ----------------------------- unassigned card ---------------------------- */

function UnassignedOrderCard({
  order,
  riders,
  assign,
  now,
}: {
  order: OrderRow;
  riders: RiderBoardEntry[];
  assign: AssignMutation;
  now: number;
}) {
  const [riderId, setRiderId] = React.useState("");
  const fb = opFeedback(assign, order.id);
  const waitMin =
    order.orderDate != null ? Math.max(0, Math.round((now - order.orderDate) / 60_000)) : null;
  const waitColor =
    waitMin == null
      ? "var(--text-dim)"
      : waitMin > 20
        ? "#f87171"
        : waitMin > 10
          ? "#fbbf24"
          : "var(--text-dim)";
  const waitBg =
    waitMin != null && waitMin > 20
      ? "#f8717114"
      : waitMin != null && waitMin > 10
        ? "#fbbf2414"
        : "transparent";

  return (
    <li role="listitem" className="lm-soft rounded-lg p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-[var(--text-strong)]">
          {order.orderNumber}
        </span>
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
          style={{ color: waitColor, background: waitBg }}
          title="Time since the order was placed"
        >
          {relativeMinutes(order.orderDate, now)}
        </span>
      </div>
      <p className="mt-1 truncate text-[11px] text-[var(--text-dim)]">
        {order.customer} · {order.zone} · {fmtINR(order.orderValue)}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <select
          value={riderId}
          onChange={(e) => setRiderId(e.target.value)}
          aria-label={`Select rider for ${order.orderNumber}`}
          className="h-9 min-w-0 flex-1 rounded-md border px-2 text-xs"
          style={SELECT_STYLE}
        >
          <option value="">Select rider…</option>
          {riders.map((r) => (
            <option key={r.id} value={r.id}>
              {`${r.name} · ${r.zoneName} · ${r.activeNow}/${r.capacityPerShift}`}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => assign.mutate(order.id, riderId)}
          disabled={!riderId || fb.pending}
          aria-label={`Assign rider to ${order.orderNumber}`}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-md px-2.5 text-xs font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: "var(--accent)" }}
        >
          Assign
        </button>
      </div>
      {fb.error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-[#f87171]">
          {fb.error}
        </p>
      ) : null}
      {fb.success ? (
        <p role="status" className="mt-1.5 text-xs font-medium text-[#34d399]">
          Rider assigned
        </p>
      ) : null}
    </li>
  );
}

function UnassignedQueueCard({
  orders,
  riders,
  assign,
  simulate,
  now,
}: {
  orders: OrderRow[];
  riders: RiderBoardEntry[];
  assign: AssignMutation;
  simulate: ReturnType<typeof useSimulateOrders>;
  now: number;
}) {
  return (
    <LmCard aria-label="Unassigned queue">
      <CardHeader
        title="Unassigned queue"
        subtitle="Ready for dispatch — waiting for a rider"
        badge={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => simulate.mutate(5)}
              disabled={simulate.isPending}
              aria-label="Simulate 5 new orders entering the pipeline"
              title="Simulate 5 new orders entering the pipeline (demo artifact — clears on dataset rebuild)"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-[11px] font-medium text-[var(--text-soft)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)] disabled:opacity-60"
            >
              <Zap
                className={`h-3.5 w-3.5 ${simulate.isPending ? "animate-pulse" : ""}`}
                aria-hidden="true"
              />
              {simulate.isPending ? "Simulating\u2026" : "Simulate new orders"}
            </button>
            <CountBadge n={orders.length} color="#f59e0b" />
          </div>
        }
      />
      {orders.length === 0 ? (
        <EmptyState
          title="Queue is clear — every ready order has a rider"
          icon={<CheckCircle2 className="h-7 w-7" aria-hidden="true" />}
        />
      ) : (
        <ul
          role="list"
          className="lm-scroll list-none max-h-[420px] space-y-2 overflow-y-auto pr-1"
        >
          {orders.map((o) => (
            <UnassignedOrderCard key={o.id} order={o} riders={riders} assign={assign} now={now} />
          ))}
        </ul>
      )}
    </LmCard>
  );
}

/* ------------------------------ active card ------------------------------- */

function ActiveOrderCard({
  order,
  advance,
  now,
}: {
  order: OrderRow;
  advance: StatusMutation;
  now: number;
}) {
  const fb = opFeedback(advance, order.id);
  const pastSla = now > order.promisedAt;
  const eta = order.deliveryTime ?? order.promisedAt;

  return (
    <li role="listitem" className="lm-soft rounded-lg p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-[var(--text-strong)]">
          {order.orderNumber}
        </span>
        <StatusBadge status={order.status} />
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          style={
            pastSla
              ? { background: "#ef44441a", color: "#f87171" }
              : { background: "var(--surface-soft)", color: "var(--text-dim)" }
          }
        >
          {pastSla ? "PAST SLA" : "on track"}
        </span>
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-dim)]">
        <span className="inline-flex items-center gap-1">
          <Bike className="h-3 w-3" aria-hidden="true" />
          {order.rider ?? "Unassigned"}
        </span>
        <span aria-hidden="true">·</span>
        <span>{order.zone}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{fmtINR(order.orderValue)}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">ETA {fmtDateTime(eta)}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {order.status === "RIDER_ASSIGNED" ? (
          <button
            type="button"
            className={BTN_BASE}
            style={{ background: "var(--accent)", color: "#fff" }}
            disabled={fb.pending}
            onClick={() => advance.mutate(order.id, "OUT_FOR_DELIVERY")}
            aria-label={`Dispatch rider for ${order.orderNumber}`}
          >
            Dispatch rider
          </button>
        ) : null}
        {order.status === "OUT_FOR_DELIVERY" ? (
          <>
            <button
              type="button"
              className={BTN_BASE}
              style={{ background: "#10b981", color: "#fff" }}
              disabled={fb.pending}
              onClick={() => advance.mutate(order.id, "DELIVERED")}
              aria-label={`Mark ${order.orderNumber} delivered`}
            >
              Mark delivered
            </button>
            <button
              type="button"
              className={`${BTN_BASE} border`}
              style={{ borderColor: "#ef444455", color: "#f87171" }}
              disabled={fb.pending}
              onClick={() =>
                advance.mutate(order.id, "FAILED_DELIVERY", "Delivery attempt failed")
              }
              aria-label={`Mark ${order.orderNumber} as failed delivery`}
            >
              Mark failed
            </button>
          </>
        ) : null}
        {order.status === "FAILED_DELIVERY" ? (
          <>
            <button
              type="button"
              className={BTN_BASE}
              style={{ background: "#f97316", color: "#fff" }}
              disabled={fb.pending}
              onClick={() => advance.mutate(order.id, "OUT_FOR_DELIVERY")}
              aria-label={`Re-attempt delivery for ${order.orderNumber}`}
            >
              Re-attempt delivery
            </button>
            <button
              type="button"
              className={`${BTN_BASE} border`}
              style={{ borderColor: "var(--line-strong)", color: "var(--text-soft)" }}
              disabled={fb.pending}
              onClick={() => advance.mutate(order.id, "CANCELLED", "Cancelled from dispatch board")}
              aria-label={`Cancel order ${order.orderNumber}`}
            >
              Cancel order
            </button>
          </>
        ) : null}
      </div>
      {fb.error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-[#f87171]">
          {fb.error}
        </p>
      ) : null}
    </li>
  );
}

function ActiveDeliveriesCard({
  orders,
  advance,
  now,
}: {
  orders: OrderRow[];
  advance: StatusMutation;
  now: number;
}) {
  return (
    <LmCard aria-label="Active deliveries">
      <CardHeader
        title="Active deliveries"
        subtitle="Assigned · Out for delivery · Failed (awaiting re-attempt)"
        badge={<CountBadge n={orders.length} color="#f97316" />}
      />
      {orders.length === 0 ? (
        <EmptyState
          title="No active deliveries in this view"
          icon={<PackageOpen className="h-7 w-7" aria-hidden="true" />}
        />
      ) : (
        <ul
          role="list"
          className="lm-scroll list-none max-h-[520px] space-y-2 overflow-y-auto pr-1"
        >
          {orders.map((o) => (
            <ActiveOrderCard key={o.id} order={o} advance={advance} now={now} />
          ))}
        </ul>
      )}
    </LmCard>
  );
}

/* ------------------------------ zone workload ----------------------------- */

function ZoneWorkloadCard({ zones }: { zones: DispatchBoard["zoneWorkload"] }) {
  const sorted = React.useMemo(
    () => [...zones].sort((a, b) => b.active + b.unassigned - (a.active + a.unassigned)),
    [zones]
  );
  return (
    <LmCard aria-label="Zone workload">
      <CardHeader title="Zone workload" subtitle="Live active + unassigned by zone" />
      {sorted.length === 0 ? (
        <EmptyState title="No zone workload in this view" />
      ) : (
        <>
          <ul role="list" className="list-none space-y-3">
            {sorted.map((z) => {
              const total = z.active + z.unassigned;
              const activePct = Math.round((z.active / (total || 1)) * 100);
              return (
                <li key={z.zone} role="listitem" className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-[var(--text-mid)]">
                      {z.zone}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-dim)]">
                      a{z.active} · u{z.unassigned}
                    </span>
                  </div>
                  <div
                    className="flex h-2 w-full overflow-hidden rounded-full"
                    style={{ background: "var(--inset)" }}
                    role="presentation"
                  >
                    {z.active > 0 ? (
                      <div style={{ width: `${activePct}%`, background: "#f97316" }} />
                    ) : null}
                    {z.unassigned > 0 ? (
                      <div
                        style={{ width: `${total ? 100 - activePct : 0}%`, background: "#f59e0b" }}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center gap-4 text-[10px] text-[var(--text-dim)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: "#f97316" }}
                aria-hidden="true"
              />
              Active
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: "#f59e0b" }}
                aria-hidden="true"
              />
              Unassigned
            </span>
          </div>
        </>
      )}
    </LmCard>
  );
}

/* --------------------------- rider availability --------------------------- */

function RiderBoardCard({ rider }: { rider: RiderBoardEntry }) {
  const s = AVAIL_STYLES[rider.availability];
  const VehicleIcon = rider.vehicle === "E-Van" || rider.vehicle === "Truck" ? Truck : Bike;
  const utilPct = rider.capacityPerShift > 0 ? (rider.activeNow / rider.capacityPerShift) * 100 : 0;
  return (
    <li role="listitem" className="lm-soft rounded-lg p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-semibold text-[var(--text-strong)]">
            {rider.name}
          </span>
          <VehicleIcon className="h-3.5 w-3.5 shrink-0 text-[var(--text-dim)]" aria-hidden="true" />
        </span>
        <span className="lm-badge shrink-0" style={{ background: s.bg, color: s.fg }}>
          {s.label}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-dim)]">
        <span className="truncate">{rider.zoneName}</span>
        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
          <Star className="h-3 w-3 text-[#fbbf24]" aria-hidden="true" />
          {rider.rating.toFixed(1)}
        </span>
      </div>
      <div className="mt-2">
        <UtilizationBar pct={utilPct} />
        <p className="mt-1 text-[10px] tabular-nums text-[var(--text-dim6)]">
          {rider.activeNow}/{rider.capacityPerShift} active · {rider.deliveriesToday} delivered
          today
        </p>
      </div>
    </li>
  );
}

function RiderAvailabilityCard({ board }: { board: DispatchBoard }) {
  const [zoneFilter, setZoneFilter] = React.useState("");
  const [availFilter, setAvailFilter] = React.useState<AvailFilterValue>("ALL");

  const zoneNames = React.useMemo(
    () =>
      Array.from(
        new Set<string>([
          ...board.zoneWorkload.map((z) => z.zone),
          ...board.riderBoard.map((r) => r.zoneName),
        ])
      ).sort((a, b) => a.localeCompare(b)),
    [board.zoneWorkload, board.riderBoard]
  );

  const visibleRiders = React.useMemo(
    () =>
      board.riderBoard.filter(
        (r) =>
          (zoneFilter === "" || r.zoneName === zoneFilter) &&
          (availFilter === "ALL" || r.availability === availFilter)
      ),
    [board.riderBoard, zoneFilter, availFilter]
  );

  return (
    <LmCard aria-label="Rider availability">
      <CardHeader
        title="Rider availability"
        subtitle={`${board.riderBoard.length} riders · click select to filter board`}
      />
      <div className="space-y-2">
        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          aria-label="Filter riders by zone"
          className={SELECT_CLASS}
          style={SELECT_STYLE}
        >
          <option value="">All zones</option>
          {zoneNames.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter riders by availability"
        >
          {AVAIL_CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setAvailFilter(c.id)}
              aria-pressed={availFilter === c.id}
              className={`lm-chip min-h-[36px] ${availFilter === c.id ? "is-active" : ""}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {visibleRiders.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="No riders match the current filters"
            icon={<Users className="h-7 w-7" aria-hidden="true" />}
          />
        </div>
      ) : (
        <div
          role="list"
          className="lm-scroll list-none mt-3 grid max-h-[420px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-1"
        >
          {visibleRiders.map((r) => (
            <RiderBoardCard key={r.id} rider={r} />
          ))}
        </div>
      )}
    </LmCard>
  );
}

/* ------------------------------ main component ---------------------------- */

const SECTION_HEADER = {
  eyebrow: "Dispatch Control",
  title: "Rider assignment & live operations",
  desc: "Assign available riders to the unassigned queue, advance delivery states and watch zone workload rebalance in real time. Assignment rules follow the order lifecycle.",
} as const;

export function DispatchTab() {
  const filters = useApiFilters();
  const board = useDispatchBoard(filters);
  const assign = useAssignRider();
  const advance = useChangeStatus();
  const simulate = useSimulateOrders();
  const now = useNow(30_000);

  if (board.isError) {
    return (
      <section aria-label="Dispatch control centre">
        <SectionHeader {...SECTION_HEADER} />
        <ErrorState
          message={board.error?.message ?? "Unable to load the dispatch board."}
          onRetry={() => void board.refetch()}
        />
      </section>
    );
  }

  if (!board.data) {
    return (
      <section aria-label="Dispatch control centre">
        <SectionHeader {...SECTION_HEADER} />
        <LoadingBlock rows={6} />
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <LmCard aria-label="Unassigned queue loading">
            <ChartSkeleton height={400} />
          </LmCard>
          <LmCard aria-label="Active deliveries loading">
            <ChartSkeleton height={500} />
          </LmCard>
          <div className="space-y-4">
            <LmCard aria-label="Zone workload loading">
              <ChartSkeleton height={180} />
            </LmCard>
            <LmCard aria-label="Rider availability loading">
              <ChartSkeleton height={280} />
            </LmCard>
          </div>
        </div>
      </section>
    );
  }

  const data = board.data;
  const eligibleRiders = data.riderBoard.filter(
    (r) => r.availability === "AVAILABLE" || r.availability === "ON_DELIVERY"
  );
  const applying = assign.isPending || advance.isPending;
  const bannerError = assign.isError ? assign.error : advance.isError ? advance.error : null;

  return (
    <section aria-label="Dispatch control centre">
      <SectionHeader {...SECTION_HEADER} />

      {/* mutation status banner */}
      {applying || bannerError ? (
        <div className="mb-4 flex flex-wrap items-center gap-2" aria-live="polite">
          {applying ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium text-[var(--text-dim)]"
              style={{ borderColor: "var(--line)", background: "var(--surface-soft)", height: 36 }}
            >
              <Spinner className="h-3.5 w-3.5" />
              Applying change…
            </span>
          ) : null}
          {bannerError ? (
            <div
              role="alert"
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md border px-3"
              style={{ borderColor: "#ef444445", background: "#ef444414", minHeight: 36 }}
            >
              <p className="min-w-0 truncate text-xs font-medium text-[#f87171]">
                {bannerError.message}
              </p>
              <button
                type="button"
                onClick={() => {
                  assign.reset();
                  advance.reset();
                }}
                aria-label="Dismiss operation error"
                title="Dismiss error"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#f87171] transition-colors hover:bg-[#ef44441a]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* stats strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Unassigned" value={data.counts.unassigned} icon={UserPlus} color="#f59e0b" />
        <StatTile label="Active deliveries" value={data.counts.active} icon={Bike} color="#f97316" />
        <StatTile
          label="Available riders"
          value={data.counts.availableRiders}
          icon={UserCheck}
          color="#10b981"
        />
        <StatTile
          label="On delivery / at capacity"
          value={data.counts.onDeliveryRiders}
          icon={Truck}
          color="#14b8a6"
        />
        <StatTile label="Off duty" value={data.counts.offDutyRiders} icon={UserX} color="#a1a1aa" />
      </div>

      {/* main grid */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <UnassignedQueueCard
          orders={data.unassigned}
          riders={eligibleRiders}
          assign={assign}
          simulate={simulate}
          now={now}
        />
        <ActiveDeliveriesCard orders={data.active} advance={advance} now={now} />
        <div className="space-y-4">
          <ZoneWorkloadCard zones={data.zoneWorkload} />
          <RiderAvailabilityCard board={data} />
        </div>
      </div>
    </section>
  );
}

export default DispatchTab;
