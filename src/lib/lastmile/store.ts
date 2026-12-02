/**
 * Server-side singleton store for the Last-Mile Operations Control Centre.
 *
 * The 10k+ order dataset is generated deterministically in memory (keyed to
 * the current IST day, so order IDs are stable across restarts within the
 * same simulated day); operator actions (rider assignment, status
 * transitions) are appended to a SQLite table via Prisma BEFORE the in-memory
 * state is touched, and replayed for as long as the same dataset window is
 * active — so the simulated control tower keeps its visitor state across
 * dev reloads and restarts, and never mutates state that failed to persist.
 */

import { db } from "@/lib/db";
import {
  generateDataset,
  buildJourney,
  istDayKey,
  istMidnightUtc,
  makeLiveOrder,
} from "./generator";
import { createRng } from "./rng";
import { PRODUCTS } from "./catalog";
import type {
  AnalyticsPayload,
  AlertsPayload,
  CancellationPoint,
  DailyPoint,
  DatasetMeta,
  DispatchBoard,
  Hub,
  HubMetrics,
  HourlyPoint,
  JourneyEvent,
  LeaderboardRow,
  OpsAlert,
  OpsFilters,
  Order,
  OrderDetail,
  OrderRow,
  OrdersPage,
  OrderStatus,
  Rider,
  RiderMetrics,
  SlaBreachPoint,
  StatusSlice,
  SummaryKpis,
  ZoneMetrics,
} from "./types";
import {
  ACTIVE_STATUSES as ACTIVE,
  DEMO_DISCLAIMER,
  STATUS_LABELS,
} from "./types";

const MINUTE = 60_000;

export interface ParsedFilters extends OpsFilters {
  search?: string;
  from?: number;
  to?: number;
}

/**
 * Shared store cell shape. Exported (type-only) so QA/verification scripts
 * can construct a store snapshot without booting Prisma — the interface was
 * previously module-private and broke `tsc --noEmit` for scripts/ tools.
 */
export interface StoreState {
  anchor: number;
  /** IST-day key of the generated dataset window — stamped on every ops event. */
  version: string;
  /** Sequence counter for live-injected (Simulate new orders) order IDs. */
  liveSeq: number;
  orders: Order[];
  riders: Rider[];
  hubs: Hub[];
  zones: import("./types").DeliveryZone[];
}

/**
 * Shared store cell.
 *
 * Next.js dev bundles this module once per route entry, so module-level
 * variables would give every route its own cached dataset — a mutation made
 * through one route would be invisible to the others. Storing the state on
 * `globalThis` (the standard Next.js dev-singleton pattern) keeps one shared
 * instance per server process. Production standalone runs a single module
 * instance, so this is purely a dev-consistency guard.
 */
interface StoreCell {
  state: StoreState | null;
  initPromise: Promise<StoreState> | null;
}

const globalRef = globalThis as unknown as { __lastmileStoreCell?: StoreCell };
const cell: StoreCell = (globalRef.__lastmileStoreCell ??= {
  state: null,
  initPromise: null,
});

/* ------------------------------- lifecycle ------------------------------- */

/**
 * L-13 — per-IST-day FROZEN SNAPSHOT design:
 *
 * The dataset is generated once per simulated (IST) day and then treated as
 * an immutable cohort: order IDs, identity fields, baskets, the duplicate
 * rows and the historical pipeline statuses/timestamps all FREEZE at build
 * time. The only thing that moves during the day is what operator actions
 * (dispatch ops) explicitly mutate, plus the derived `deliveriesToday`
 * counters computed from ops-driven status changes against the live clock.
 * Nothing else in the dataset "ages" — a KPI queried at 09:00 and at 21:00
 * returns the same numbers unless an operator actually did something, which
 * keeps the demo deterministic and reproducible per day.
 *
 * L-14 — REPLAY IS REBUILD-ONLY with a single-writer contract:
 *
 * Persisted ops events are applied ONLY during buildState() (via
 * reapplyOpsEvents below). While the process is live, every mutation goes
 * through this single in-process writer (assignRider/changeStatus, which
 * persist-first then mutate); routes never mutate the dataset directly. An
 * event committed by another process (or by a route in a different dev
 * bundle) AFTER this cell was built is INVISIBLE until the cell is rebuilt
 * — i.e. on IST-day rollover, restart, or demo reset. There is no hot
 * reload of foreign events by design: rebuilding mid-flight would rewind
 * live operator state, so the store deliberately trades cross-process
 * freshness for single-writer consistency.
 */
async function buildState(): Promise<StoreState> {
  const now = Date.now();
  // The 30-day window is keyed to the current IST day so order IDs and rows
  // are identical across server restarts within the same simulated day;
  // pipeline statuses still advance to the live clock (`now`). A new IST
  // day rolls the window forward and retires the previous day's ops events.
  const dayAnchor = istMidnightUtc(now, 0);
  const dataset = generateDataset(dayAnchor, now);
  const st: StoreState = {
    anchor: now,
    version: istDayKey(dayAnchor),
    liveSeq: 200_001,
    orders: dataset.orders,
    riders: dataset.riders,
    hubs: dataset.hubs,
    zones: dataset.zones,
  };
  await reapplyOpsEvents(st);
  return st;
}

export async function getStore(): Promise<StoreState> {
  // Roll the simulated day forward while the process stays live: if the IST
  // day has changed since the cached dataset was built, drop the cell so the
  // next access rebuilds the new window (older ops events are retired by
  // reapplyOpsEvents during the rebuild — dataset-version stamping).
  const today = istDayKey(Date.now());
  if (cell.state && cell.state.version !== today) {
    console.log(
      `[lastmile/store] IST day rolled over (${cell.state.version} → ${today}) — rebuilding dataset window`
    );
    cell.state = null;
    cell.initPromise = null;
  }
  if (cell.state) return cell.state;
  if (!cell.initPromise) {
    cell.initPromise = buildState()
      .then((s) => {
        cell.state = s;
        return s;
      })
      .catch((e) => {
        cell.initPromise = null;
        throw e;
      });
  }
  return cell.initPromise;
}

/**
 * Demo reset — wipes every persisted operator action (Prisma) and drops the
 * in-memory dataset cell so the next access rebuilds the pristine
 * deterministic simulation. Safety valve for the public demo: accumulated
 * visitor mutations (rider assignments, status changes) can always be
 * undone without touching any real data.
 */
export async function resetDemoStore(
  options?: { all?: boolean; sessionId?: string | null }
): Promise<{ deletedEvents: number; scope: "session" | "all" }> {
  // Default scope: the calling visitor's OWN actions (cookie-attributed), so
  // one visitor's reset doesn't wipe the shared board for everyone else.
  // `all: true` clears every visitor's actions (used by the owner/QA).
  const where =
    options?.all || !options?.sessionId
      ? {}
      : { sessionId: options.sessionId };
  const res = await db.lastmileOpsEvent.deleteMany({ where });
  cell.state = null;
  cell.initPromise = null;
  return { deletedEvents: res.count, scope: options?.all ? "all" : "session" };
}

/**
 * Live demo control — inject `count` fresh orders "just placed" into the
 * in-memory dataset, some pre-advanced a stage or two so the dispatch board
 * feels alive. Injected orders live in memory only: they are part of the
 * simulated day and disappear on the next dataset rebuild (documented in
 * the UI toast), so no persisted state is polluted.
 */
export function simulateNewOrders(
  st: StoreState,
  count: number
): { created: Order[] } {
  const rng = createRng((Date.now() ^ (st.liveSeq * 7919)) >>> 0);
  const ridersByHub = new Map<string, Rider[]>();
  for (const r of st.riders) {
    const list = ridersByHub.get(r.hubId) ?? [];
    list.push(r);
    ridersByHub.set(r.hubId, list);
  }
  const created: Order[] = [];
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const o = makeLiveOrder(rng, st.liveSeq++, now, st.riders, ridersByHub);
    st.orders.push(o);
    created.push(o);
    // Pre-advance a slice of the injects through the legal state machine so
    // the new cohort spreads across Confirmed / Packed / Ready for Dispatch.
    if (rng.chance(0.45)) {
      applyStatusChange(st, o, "PACKED", now, undefined, false);
    }
    if (o.status === "PACKED" && rng.chance(0.55)) {
      applyStatusChange(st, o, "READY_FOR_DISPATCH", now, undefined, false);
    }
    buildJourney(o);
  }
  return { created };
}

async function reapplyOpsEvents(st: StoreState) {
  // Only events recorded against the CURRENT dataset window are replayed;
  // anything older (previous simulated day) is retired so a rebuilt
  // dataset can never be mutated by events for order IDs it does not own.
  const stale = await db.lastmileOpsEvent.deleteMany({
    where: { datasetVersion: { not: st.version } },
  });
  if (stale.count > 0) {
    console.log(
      `[lastmile/store] retired ${stale.count} ops event(s) from an older dataset window (${st.version})`
    );
  }

  const events = await db.lastmileOpsEvent.findMany({
    where: { datasetVersion: st.version },
    orderBy: { createdAt: "asc" },
  });
  const invalid: string[] = [];
  for (const ev of events) {
    const order = st.orders.find((o) => o.id === ev.orderId);
    if (!order) {
      invalid.push(ev.id);
      continue;
    }
    try {
      if (ev.action === "ASSIGN_RIDER" && ev.riderId) {
        applyAssignment(st, order, ev.riderId, ev.createdAt.getTime());
      } else if (ev.action === "UPDATE_STATUS" && ev.newStatus) {
        applyStatusChange(
          st,
          order,
          ev.newStatus as OrderStatus,
          ev.createdAt.getTime(),
          ev.reason ?? undefined,
          false
        );
      } else {
        invalid.push(ev.id);
      }
    } catch {
      // The simulated world may already have moved past a persisted event
      // (e.g. the order reached Delivered on its own). Persisted events are
      // demo artifacts only — skip invalid ones and purge them so the
      // store converges. Live operator actions (POST /api/lastmile/dispatch)
      // stay strict.
      invalid.push(ev.id);
    }
  }
  if (invalid.length > 0) {
    await db.lastmileOpsEvent.deleteMany({ where: { id: { in: invalid } } });
  }
}

/* -------------------------------- filters -------------------------------- */

export function parseFilters(url: URL): ParsedFilters {
  const p = url.searchParams;
  const get = (k: string) => p.get(k)?.trim() || undefined;
  const list = (k: string) =>
    get(k)
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const num = (k: string) => {
    const v = get(k);
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  return {
    from: num("from"),
    to: num("to"),
    hubs: list("hubs"),
    zones: list("zones"),
    statuses: list("statuses") as OpsFilters["statuses"],
    search: get("search") || undefined,
  };
}

function matchesFilters(o: Order, f: ParsedFilters): boolean {
  if (o.placedAt == null) return false;
  if (f.from != null && o.placedAt < f.from) return false;
  if (f.to != null && o.placedAt > f.to) return false;
  if (f.hubs?.length && !f.hubs.includes(o.hubId)) return false;
  if (f.zones?.length && !f.zones.includes(o.zoneId)) return false;
  if (f.statuses?.length && !f.statuses.includes(o.status)) return false;
  if (f.search) {
    const q = f.search.toLowerCase();
    if (
      !o.orderNumber.toLowerCase().includes(q) &&
      !o.customerName.toLowerCase().includes(q) &&
      !o.id.toLowerCase().includes(q)
    ) {
      return false;
    }
  }
  return true;
}

/** Raw rows (duplicates included) — used by the orders table & CSV export. */
function filteredRaw(st: StoreState, f: ParsedFilters): Order[] {
  return st.orders.filter((o) => matchesFilters(o, f));
}

/** De-duplicated view — the KPI / analytics source of truth. */
function filteredUnique(st: StoreState, f: ParsedFilters): Order[] {
  return st.orders.filter((o) => !o.isDuplicate && matchesFilters(o, f));
}

/**
 * L-3 — single shared duplicate-row filter used by BOTH getSummary
 * (duplicateRecords KPI) and getAlerts (dataQuality.duplicateRecords).
 *
 * Semantics: respects from/to/hubs/zones/statuses but deliberately IGNORES
 * `search` — duplicates are a dataset-quality property of the ingestion
 * pipeline, not a row filter for the orders table's text query.
 */
function countDuplicates(st: StoreState, f: ParsedFilters): Order[] {
  return st.orders.filter(
    (o) =>
      o.isDuplicate &&
      o.placedAt != null &&
      (f.from == null || o.placedAt >= f.from) &&
      (f.to == null || o.placedAt <= f.to) &&
      (!f.hubs?.length || f.hubs.includes(o.hubId)) &&
      (!f.zones?.length || f.zones.includes(o.zoneId)) &&
      (!f.statuses?.length || f.statuses.includes(o.status))
  );
}

/* ---------------------------- shared metric ops --------------------------- */

const deliveredOk = (o: Order) =>
  o.status === "DELIVERED" && o.deliveredAt != null;
const isOnTime = (o: Order) =>
  deliveredOk(o) && o.deliveredAt! <= o.promisedAt;
const deliveryMinutes = (o: Order): number | null =>
  o.dispatchedAt != null && o.deliveredAt != null
    ? Math.max(1, Math.round((o.deliveredAt - o.dispatchedAt) / MINUTE))
    : null;

function pct(n: number, d: number): number {
  return d > 0 ? Math.round((n / d) * 1000) / 10 : 0;
}

function deltaPct(cur: number, prev: number): number {
  // No previous-period data (e.g. the 30-day window reaches back before the
  // dataset start, or a filtered hub had no orders last period) — a percentage
  // is meaningless. Emit NaN which serialises to null over JSON and hides the
  // delta pill in the UI instead of showing a misleading ▲ 100%.
  if (prev === 0) return cur === 0 ? 0 : NaN;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}

function mean(list: number[]): number {
  if (!list.length) return 0;
  return Math.round(list.reduce((s, v) => s + v, 0) / list.length);
}

/* -------------------------------- summary -------------------------------- */

/**
 * L-1 — two DIFFERENT failure metrics live side by side (do not merge them):
 *
 *  - `failedOrders`  = STATUS-based: orders whose CURRENT status is
 *    FAILED_DELIVERY. It completes the status partition
 *    (deliveredOrders + pendingOrders + cancelledOrders + failedOrders ==
 *     totalOrders) because every order is in exactly one of: DELIVERED,
 *    one of the six ACTIVE pre-dispatch statuses, CANCELLED, FAILED_DELIVERY.
 *
 *  - `failedDeliveries` = JOURNEY-based: orders whose journey CONTAINS a
 *    FAILED_DELIVERY event — including orders that failed once and were
 *    later delivered on a re-attempt (their current status is DELIVERED, so
 *    they are NOT in failedOrders). It counts "failed delivery incidents",
 *    not current-state rows.
 */
function computeKpis(list: Order[]): Omit<SummaryKpis, "deltas" | "duplicateRecords" | "missingTimestampOrders"> {
  const delivered = list.filter(deliveredOk);
  const revenue = delivered.reduce((s, o) => s + o.orderValue, 0);
  const onTime = delivered.filter(isOnTime).length;
  const late = delivered.length - onTime;
  return {
    totalOrders: list.length,
    deliveredOrders: delivered.length,
    pendingOrders: list.filter((o) => ACTIVE.includes(o.status)).length,
    cancelledOrders: list.filter((o) => o.status === "CANCELLED").length,
    totalRevenue: revenue,
    avgOrderValue: delivered.length ? Math.round(revenue / delivered.length) : 0,
    onTimePct: pct(onTime, delivered.length),
    avgDeliveryMinutes: mean(delivered.map(deliveryMinutes).filter((v): v is number => v != null)),
    failedDeliveries: list.filter((o) => o.journey.some((j) => j.status === "FAILED_DELIVERY")).length,
    failedOrders: list.filter((o) => o.status === "FAILED_DELIVERY").length,
    lateDeliveries: late,
  };
}

export function getSummary(st: StoreState, f: ParsedFilters): SummaryKpis {
  const list = filteredUnique(st, f);
  const kpis = computeKpis(list);

  // L-3: shared duplicate filter (same result as getAlerts.dataQuality).
  const duplicates = countDuplicates(st, f).length;
  const missingTs = list.filter((o) => o.missingFields.length > 0).length;

  // previous equal-length window for deltas. The boundary instant is
  // EXCLUDED from the previous window (to: f.from - 1 ms): order timestamps
  // are minute-aligned, so `to: f.from` would double-count an order placed
  // exactly at `from` in both windows.
  let prevList: Order[] = [];
  if (f.from != null && f.to != null) {
    const span = f.to - f.from;
    prevList = filteredUnique(st, { ...f, from: f.from - span, to: f.from - 1 });
  }
  const prev = computeKpis(prevList);
  const hasPrevData = prevList.length > 0;

  return {
    ...kpis,
    duplicateRecords: duplicates,
    missingTimestampOrders: missingTs,
    deltas: hasPrevData
      ? {
          totalOrders: deltaPct(kpis.totalOrders, prev.totalOrders),
          deliveredOrders: deltaPct(kpis.deliveredOrders, prev.deliveredOrders),
          pendingOrders: deltaPct(kpis.pendingOrders, prev.pendingOrders),
          cancelledOrders: deltaPct(kpis.cancelledOrders, prev.cancelledOrders),
          totalRevenue: deltaPct(kpis.totalRevenue, prev.totalRevenue),
          avgOrderValue: deltaPct(kpis.avgOrderValue, prev.avgOrderValue),
          onTimePct: Math.round((kpis.onTimePct - prev.onTimePct) * 10) / 10,
          avgDeliveryMinutes:
            Math.round((kpis.avgDeliveryMinutes - prev.avgDeliveryMinutes) * 10) / 10,
        }
      : {
          totalOrders: NaN,
          deliveredOrders: NaN,
          pendingOrders: NaN,
          cancelledOrders: NaN,
          totalRevenue: NaN,
          avgOrderValue: NaN,
          onTimePct: NaN,
          avgDeliveryMinutes: NaN,
        },
  };
}

/* --------------------------------- orders --------------------------------- */

function toRow(o: Order): OrderRow {
  const slaMet =
    o.status === "DELIVERED" ? (o.deliveredAt != null ? o.deliveredAt <= o.promisedAt : null) : null;
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    isDuplicate: o.isDuplicate,
    orderDate: o.placedAt,
    customer: o.customerName,
    hub: o.hubName,
    zone: o.zoneName,
    productCount: o.itemCount,
    productSummary: o.items
      .slice(0, 2)
      .map((i) => i.name)
      .join(", ") + (o.items.length > 2 ? ` +${o.items.length - 2} more` : ""),
    orderValue: o.orderValue,
    rider: o.riderName,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    dispatchTime: o.dispatchedAt,
    deliveryTime: o.deliveredAt,
    promisedAt: o.promisedAt,
    slaMet,
    items: o.items,
    itemCount: o.itemCount,
  };
}

export type OrdersSortField =
  | "orderDate"
  | "customer"
  | "hub"
  | "zone"
  | "orderValue"
  | "status"
  | "dispatchTime"
  | "deliveryTime"
  | "orderNumber";

export function getOrdersPage(
  st: StoreState,
  f: ParsedFilters & { page?: number; pageSize?: number; sort?: OrdersSortField; dir?: "asc" | "desc" }
): OrdersPage {
  const raw = filteredRaw(st, f);
  const searched = raw;

  const sort = f.sort ?? "orderDate";
  const dir = (f.dir ?? "desc") === "asc" ? 1 : -1;
  const val = (o: Order): string | number | null => {
    switch (sort) {
      case "orderNumber":
        return o.orderNumber;
      case "customer":
        return o.customerName;
      case "hub":
        return o.hubName;
      case "zone":
        return o.zoneName;
      case "orderValue":
        return o.orderValue;
      case "status":
        return o.status;
      case "dispatchTime":
        return o.dispatchedAt;
      case "deliveryTime":
        return o.deliveredAt ?? o.promisedAt;
      default:
        return o.placedAt;
    }
  };
  searched.sort((a, b) => {
    const va = val(a);
    const vb = val(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
    return String(va).localeCompare(String(vb)) * dir;
  });

  const page = Math.max(1, f.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, f.pageSize ?? 10));
  const total = searched.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (Math.min(page, totalPages) - 1) * pageSize;
  const rows = searched.slice(start, start + pageSize).map(toRow);
  return { rows, total, page: Math.min(page, totalPages), pageSize, totalPages };
}

export function getOrderDetail(st: StoreState, id: string): OrderDetail | null {
  const o = st.orders.find((x) => x.id === id || x.orderNumber === id);
  if (!o) return null;
  let slaStatus: OrderDetail["slaStatus"] = "IN_FLIGHT";
  const now = Date.now();
  if (o.status === "CANCELLED" || o.status === "FAILED_DELIVERY") {
    slaStatus = o.status === "CANCELLED" ? "NOT_APPLICABLE" : "BREACHED";
  } else if (o.status === "DELIVERED") {
    slaStatus = o.deliveredAt != null ? (o.deliveredAt <= o.promisedAt ? "MET" : "BREACHED") : "IN_FLIGHT";
  } else if (now > o.promisedAt) {
    slaStatus = "AT_RISK";
  }
  return {
    ...o,
    items: o.items,
    slaStatus,
    actualDeliveryMinutes:
      o.deliveredAt != null && o.placedAt != null
        ? Math.round((o.deliveredAt - o.placedAt) / MINUTE)
        : null,
    expectedDeliveryMinutes: o.slaMinutes,
    journeyWithOps: o.journey,
  };
}

/* --------------------------------- riders --------------------------------- */

export function getRiderMetrics(st: StoreState, f: ParsedFilters): RiderMetrics[] {
  const list = filteredUnique(st, f);
  // Current-shift load (live window) — same definition as the dispatch
  // board and the capacity check (see buildActiveByRider).
  const activeByRider = buildActiveByRider(st);

  return st.riders.map((r) => {
    const mine = list.filter((o) => o.riderId === r.id);
    const delivered = mine.filter(deliveredOk);
    const onTime = delivered.filter(isOnTime).length;
    const failed = mine.filter((o) =>
      o.journey.some((j) => j.status === "FAILED_DELIVERY")
    ).length;
    const active = activeByRider.get(r.id) ?? [];
    const zoneMap = new Map<string, { deliveries: number; onTime: number }>();
    for (const o of delivered) {
      const z = zoneMap.get(o.zoneName) ?? { deliveries: 0, onTime: 0 };
      z.deliveries++;
      if (isOnTime(o)) z.onTime++;
      zoneMap.set(o.zoneName, z);
    }
    const availability: RiderMetrics["availability"] = !r.onDuty
      ? "OFF_DUTY"
      : active.length >= r.capacityPerShift
        ? "AT_CAPACITY"
        : active.length > 0
          ? "ON_DELIVERY"
          : "AVAILABLE";
    return {
      id: r.id,
      name: r.name,
      vehicle: r.vehicle,
      hubName: st.hubs.find((h) => h.id === r.hubId)?.name ?? r.hubId,
      zoneName: st.zones.find((z) => z.id === r.primaryZoneId)?.name ?? r.primaryZoneId,
      rating: r.rating,
      onDuty: r.onDuty,
      deliveries: delivered.length,
      avgDeliveryMinutes: mean(delivered.map(deliveryMinutes).filter((v): v is number => v != null)),
      onTimePct: pct(onTime, delivered.length),
      failedCount: failed,
      activeNow: active.length,
      capacityPerShift: r.capacityPerShift,
      utilizationPct: pct(active.length, r.capacityPerShift),
      availability,
      zoneBreakdown: Array.from(zoneMap.entries())
        .map(([zone, v]) => ({ zone, deliveries: v.deliveries, onTimePct: pct(v.onTime, v.deliveries) }))
        .sort((a, b) => b.deliveries - a.deliveries),
    };
  });
}

/* ---------------------------------- hubs ---------------------------------- */

export function getHubMetrics(st: StoreState, f: ParsedFilters): HubMetrics[] {
  const list = filteredUnique(st, f);
  return st.hubs.map((h) => {
    const mine = list.filter((o) => o.hubId === h.id);
    const delivered = mine.filter(deliveredOk);
    const onTime = delivered.filter(isOnTime).length;
    const processed = mine.filter((o) => o.readyAt != null);
    const procMins = processed
      .filter((o) => o.placedAt != null)
      .map((o) => Math.max(1, Math.round((o.readyAt! - o.placedAt!) / MINUTE)));
    const cancelled = mine.filter((o) => o.status === "CANCELLED").length;
    return {
      id: h.id,
      name: h.name,
      city: h.city,
      staffCount: h.staffCount,
      ordersReceived: mine.length,
      ordersProcessed: processed.length,
      pendingOrders: mine.filter((o) => ACTIVE.includes(o.status)).length,
      deliveredOrders: delivered.length,
      cancelledOrders: cancelled,
      avgProcessingMinutes: mean(procMins),
      slaCompliancePct: pct(onTime, delivered.length),
      cancellationRatePct: pct(cancelled, mine.length),
    };
  });
}

/* ---------------------------------- zones --------------------------------- */

export function getZoneMetrics(st: StoreState, f: ParsedFilters): ZoneMetrics[] {
  const list = filteredUnique(st, f);
  return st.zones.map((z) => {
    const mine = list.filter((o) => o.zoneId === z.id);
    const delivered = mine.filter(deliveredOk);
    const onTime = delivered.filter(isOnTime).length;
    const failed = mine.filter((o) =>
      o.journey.some((j) => j.status === "FAILED_DELIVERY")
    ).length;
    const liveZoneScoped = st.orders.filter(
      (o) =>
        !o.isDuplicate &&
        (!f.hubs?.length || f.hubs.includes(o.hubId)) &&
        o.zoneId === z.id
    );
    // "activeRiders" = DISTINCT riders currently carrying live work in this
    // zone (a rider with two active orders is ONE active rider), scoped to
    // the hub filter like every other filtered column in this row.
    const activeRiderIds = new Set(
      liveZoneScoped
        .filter(
          (o) =>
            o.riderId &&
            (o.status === "RIDER_ASSIGNED" || o.status === "OUT_FOR_DELIVERY")
        )
        .map((o) => o.riderId!)
    );
    const unassigned = liveZoneScoped.filter(
      (o) => o.status === "READY_FOR_DISPATCH"
    ).length;
    return {
      id: z.id,
      name: z.name,
      orders: mine.length,
      delivered: delivered.length,
      onTimePct: pct(onTime, delivered.length),
      avgDeliveryMinutes: mean(delivered.map(deliveryMinutes).filter((v): v is number => v != null)),
      cancelled: mine.filter((o) => o.status === "CANCELLED").length,
      failed,
      revenue: delivered.reduce((s, o) => s + o.orderValue, 0),
      activeRiders: activeRiderIds.size,
      unassigned,
    };
  });
}

/* -------------------------------- analytics ------------------------------- */

export function getAnalytics(st: StoreState, f: ParsedFilters): AnalyticsPayload {
  const list = filteredUnique(st, f);
  const delivered = list.filter(deliveredOk);

  // hourly (IST hour of placement)
  const hourly: HourlyPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    orders: 0,
    revenue: 0,
  }));
  for (const o of list) {
    if (o.placedAt == null) continue;
    const h = istHour(o.placedAt);
    hourly[h].orders++;
  }
  for (const o of delivered) {
    if (o.placedAt == null) continue;
    hourly[istHour(o.placedAt)].revenue += o.orderValue;
  }

  // daily
  const dayMap = new Map<string, DailyPoint>();
  const bounds = dayBounds(st, f);
  for (let t = bounds.start; t <= bounds.end; t += 86_400_000) {
    const key = istDayKey(t);
    dayMap.set(key, {
      date: key,
      label: key.slice(5),
      orders: 0,
      revenue: 0,
      delivered: 0,
      cancelled: 0,
      onTimePct: 0,
    });
  }
  for (const o of list) {
    if (o.placedAt == null) continue;
    const key = istDayKey(o.placedAt);
    const pt = dayMap.get(key);
    if (!pt) continue;
    pt.orders++;
    if (o.status === "CANCELLED") pt.cancelled++;
  }
  const onTimeByDay = new Map<string, { d: number; on: number }>();
  for (const o of delivered) {
    if (o.placedAt == null) continue;
    const key = istDayKey(o.placedAt);
    const pt = dayMap.get(key);
    if (!pt) continue;
    pt.delivered++;
    pt.revenue += o.orderValue;
    const acc = onTimeByDay.get(key) ?? { d: 0, on: 0 };
    acc.d++;
    if (isOnTime(o)) acc.on++;
    onTimeByDay.set(key, acc);
  }
  // L-11: zero-denominator nulls — a day with orders but ZERO delivered has
  // no meaningful on-time percentage (emitting 0% would read as "everything
  // late"), so emit null instead. Days with no orders at all keep 0.
  for (const pt of dayMap.values()) {
    const acc = onTimeByDay.get(pt.date);
    if (pt.orders > 0 && (!acc || acc.d === 0)) {
      pt.onTimePct = null;
    } else {
      pt.onTimePct = acc ? pct(acc.on, acc.d) : 0;
    }
  }
  const daily = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // status distribution
  const statusDistribution: StatusSlice[] = (
    [
      "DELIVERED",
      "OUT_FOR_DELIVERY",
      "RIDER_ASSIGNED",
      "READY_FOR_DISPATCH",
      "PACKED",
      "CONFIRMED",
      "ORDER_PLACED",
      "FAILED_DELIVERY",
      "CANCELLED",
    ] as OrderStatus[]
  ).map((s) => ({
    status: s,
    label: STATUS_LABELS[s],
    count: list.filter((o) => o.status === s).length,
  }));

  // SLA breach per hub
  const slaBreaches: SlaBreachPoint[] = st.hubs.map((h) => {
    const hubDelivered = delivered.filter((o) => o.hubId === h.id);
    const breached = hubDelivered.filter((o) => !isOnTime(o));
    const delays = breached.map((o) =>
      o.deliveredAt != null ? Math.max(1, Math.round((o.deliveredAt - o.promisedAt) / MINUTE)) : 0
    );
    return {
      hub: h.name,
      onTime: hubDelivered.length - breached.length,
      breached: breached.length,
      breachRatePct: pct(breached.length, hubDelivered.length),
      avgDelayMinutes: mean(delays),
    };
  });

  // cancellation reasons
  const cancelled = list.filter((o) => o.status === "CANCELLED");
  const reasonMap = new Map<string, number>();
  for (const o of cancelled) {
    const r = o.cancellationReason ?? "Unknown";
    reasonMap.set(r, (reasonMap.get(r) ?? 0) + 1);
  }
  const cancellationReasons: CancellationPoint[] = Array.from(reasonMap.entries())
    .map(([reason, count]) => ({ reason, count, pct: pct(count, cancelled.length) }))
    .sort((a, b) => b.count - a.count);

  // rider leaderboard
  const riderMetrics = getRiderMetrics(st, f);
  const leaderboard: LeaderboardRow[] = riderMetrics
    .filter((r) => r.deliveries > 0)
    .sort((a, b) => b.deliveries - a.deliveries)
    .slice(0, 10)
    .map((r, i) => ({
      rank: i + 1,
      riderId: r.id,
      rider: r.name,
      zone: r.zoneName,
      deliveries: r.deliveries,
      onTimePct: r.onTimePct,
      avgDeliveryMinutes: r.avgDeliveryMinutes,
      revenue: delivered
        .filter((o) => o.riderId === r.id)
        .reduce((s, o) => s + o.orderValue, 0),
    }));

  return {
    hourly,
    daily,
    zones: getZoneMetrics(st, f),
    hubs: getHubMetrics(st, f),
    leaderboard,
    statusDistribution,
    slaBreaches,
    cancellationReasons,
  };
}

/* --------------------------------- alerts --------------------------------- */

export function getAlerts(st: StoreState, f: ParsedFilters): AlertsPayload {
  const now = Date.now();
  const list = filteredUnique(st, f);
  const alerts: OpsAlert[] = [];
  const live = st.orders.filter(
    (o) =>
      !o.isDuplicate &&
      (!f.hubs?.length || f.hubs.includes(o.hubId)) &&
      (!f.zones?.length || f.zones.includes(o.zoneId)) &&
      o.placedAt != null &&
      now - o.placedAt < 36 * 60 * MINUTE
  );

  // 1. Unassigned orders waiting for a rider
  const unassigned = live.filter((o) => o.status === "READY_FOR_DISPATCH");
  const staleUnassigned = unassigned.filter((o) => o.readyAt != null && now - o.readyAt > 10 * MINUTE);
  if (staleUnassigned.length) {
    const critical = staleUnassigned.filter((o) => o.readyAt != null && now - o.readyAt > 20 * MINUTE);
    alerts.push({
      id: "unassigned-queue",
      severity: critical.length ? "CRITICAL" : "WARNING",
      type: "UNASSIGNED_ORDER",
      title: `${staleUnassigned.length} order${staleUnassigned.length > 1 ? "s" : ""} waiting for rider assignment`,
      detail: `${critical.length} beyond the 20-minute dispatch threshold. Longest wait ${Math.max(
        ...staleUnassigned.map((o) => o.readyAt != null ? Math.round((now - o.readyAt) / MINUTE) : 0)
      )} min.`,
      entity: "Dispatch queue",
      count: staleUnassigned.length,
      orderIds: staleUnassigned.slice(0, 8).map((o) => o.id),
      action: "Assign available riders from the Dispatch board",
      at: now,
    });
  } else {
    alerts.push({
      id: "unassigned-clear",
      severity: "NORMAL",
      type: "UNASSIGNED_ORDER",
      title: "Dispatch queue clear",
      detail: "No order has been waiting for a rider beyond 10 minutes.",
      entity: "Dispatch queue",
      count: 0,
      orderIds: [],
      action: "No action needed",
      at: now,
    });
  }

  // 2. Late deliveries in flight
  const lateInFlight = live.filter(
    (o) => o.status === "OUT_FOR_DELIVERY" && now > o.promisedAt
  );
  if (lateInFlight.length) {
    alerts.push({
      id: "late-in-flight",
      severity: "CRITICAL",
      type: "LATE_DELIVERY",
      title: `${lateInFlight.length} out-for-delivery ride${lateInFlight.length > 1 ? "s" : ""} past the SLA promise`,
      detail: "Riders still en route beyond the promised delivery time. Prioritise these stops.",
      entity: "Last-mile",
      count: lateInFlight.length,
      orderIds: lateInFlight.slice(0, 8).map((o) => o.id),
      action: "Contact riders / customers, consider priority routing",
      at: now,
    });
  }

  // 3. Pending beyond threshold (hub processing stalls)
  const stalled = live.filter((o) => {
    if (o.status !== "CONFIRMED" && o.status !== "PACKED" && o.status !== "ORDER_PLACED") return false;
    const ref = o.packedAt ?? o.confirmedAt ?? o.placedAt;
    return ref != null && now - ref > 22 * MINUTE;
  });
  if (stalled.length) {
    alerts.push({
      id: "processing-stall",
      severity: stalled.length > 8 ? "CRITICAL" : "WARNING",
      type: "PENDING_THRESHOLD",
      title: `${stalled.length} order${stalled.length > 1 ? "s" : ""} stuck in hub processing beyond 22 min`,
      detail: "Confirmed/packed orders have not reached Ready for Dispatch within the processing threshold.",
      entity: "Hub processing",
      count: stalled.length,
      orderIds: stalled.slice(0, 8).map((o) => o.id),
      action: "Check picker staffing at the affected hubs",
      at: now,
    });
  }

  // 4. Unresolved failed deliveries
  const failedNow = live.filter((o) => o.status === "FAILED_DELIVERY");
  if (failedNow.length) {
    alerts.push({
      id: "failed-deliveries",
      severity: "CRITICAL",
      type: "FAILED_DELIVERY",
      title: `${failedNow.length} failed delivery record${failedNow.length > 1 ? "s" : ""} awaiting re-attempt`,
      detail: failedNow
        .slice(0, 3)
        .map((o) => `${o.orderNumber} — ${o.failureReason ?? "unknown reason"}`)
        .join("; "),
      entity: "Last-mile",
      count: failedNow.length,
      orderIds: failedNow.slice(0, 8).map((o) => o.id),
      action: "Schedule re-attempts and notify customers",
      at: now,
    });
  }

  // 5. Hub processing delay (window-level)
  // L-7: thresholds recalibrated. The dataset's typical hub processing means
  // run ≈ 18–23 min (processingFactor 0.93–1.24 × picking/queue time), so the
  // old warn>14 / crit>20 fired 1 CRITICAL + 7 WARNING alerts every single
  // day — pure noise. warn > 21 / critical > 26 let typical ops stay silent
  // and only genuinely slow hubs alert.
  const hubs = getHubMetrics(st, f);
  for (const h of hubs) {
    if (h.ordersReceived < 20) continue; // avoid noise on tiny samples
    if (h.avgProcessingMinutes > 26) {
      alerts.push({
        id: `hub-delay-${h.id}`,
        severity: "CRITICAL",
        type: "HUB_DELAY",
        title: `${h.name}: average processing ${h.avgProcessingMinutes} min`,
        detail: "Average placed-to-ready time is beyond the 26-minute critical threshold.",
        entity: h.name,
        count: h.avgProcessingMinutes,
        orderIds: [],
        action: "Audit picker allocation and batch size",
        at: now,
      });
    } else if (h.avgProcessingMinutes > 21) {
      alerts.push({
        id: `hub-delay-${h.id}`,
        severity: "WARNING",
        type: "HUB_DELAY",
        title: `${h.name}: processing trending high (${h.avgProcessingMinutes} min)`,
        detail: "Processing time above the 21-minute warning threshold.",
        entity: h.name,
        count: h.avgProcessingMinutes,
        orderIds: [],
        action: "Monitor next picking cycles",
        at: now,
      });
    }
  }

  // 6. Unusual cancellation rates
  for (const h of hubs) {
    if (h.ordersReceived < 20) continue;
    if (h.cancellationRatePct >= 12) {
      alerts.push({
        id: `cancel-spike-${h.id}`,
        severity: "CRITICAL",
        type: "CANCELLATION_SPIKE",
        title: `${h.name}: cancellation rate ${h.cancellationRatePct}%`,
        detail: "Cancellation rate is unusually high for the selected window (critical threshold 12%).",
        entity: h.name,
        count: h.cancellationRatePct,
        orderIds: [],
        action: "Investigate top cancellation reasons for this hub",
        at: now,
      });
    } else if (h.cancellationRatePct >= 8) {
      alerts.push({
        id: `cancel-spike-${h.id}`,
        severity: "WARNING",
        type: "CANCELLATION_SPIKE",
        title: `${h.name}: cancellation rate ${h.cancellationRatePct}%`,
        detail: "Cancellation rate above the 8% warning threshold.",
        entity: h.name,
        count: h.cancellationRatePct,
        orderIds: [],
        action: "Review stock levels and address quality",
        at: now,
      });
    }
  }

  // 7. Data quality — duplicate records
  // L-3: shared duplicate filter — identical numbers to the summary KPI
  // (status filter included; search deliberately ignored).
  const dups = countDuplicates(st, f);
  if (dups.length) {
    alerts.push({
      id: "dup-records",
      severity: "WARNING",
      type: "DUPLICATE_RECORD",
      title: `${dups.length} duplicate order record${dups.length > 1 ? "s" : ""} detected`,
      detail: "Rows flagged during ingestion validation; excluded from KPIs automatically.",
      entity: "Data quality",
      count: dups.length,
      orderIds: dups.slice(0, 6).map((o) => o.id),
      action: "Review in the Orders table (marked Duplicate)",
      at: now,
    });
  }

  // 8. Data quality — missing timestamps
  const missingTs = list.filter((o) => o.missingFields.length > 0);
  if (missingTs.length) {
    alerts.push({
      id: "missing-ts",
      severity: "WARNING",
      type: "MISSING_TIMESTAMP",
      title: `${missingTs.length} order${missingTs.length > 1 ? "s" : ""} with missing lifecycle timestamps`,
      detail: "Upstream scanner events did not land for these orders; SLA maths degrades gracefully.",
      entity: "Data quality",
      count: missingTs.length,
      orderIds: missingTs.slice(0, 6).map((o) => o.id),
      action: "Backfill from hub scanner logs (simulated)",
      at: now,
    });
  }

  // 9. Healthy note
  const delivered = list.filter(deliveredOk);
  const onTime = delivered.filter(isOnTime).length;
  const otp = pct(onTime, delivered.length);
  if (otp >= 90 && delivered.length > 0) {
    alerts.push({
      id: "sla-healthy",
      severity: "NORMAL",
      type: "SLA_HEALTHY",
      title: `On-time delivery steady at ${otp}%`,
      detail: `SLA compliance is within the 90% operating target for the selected window (${delivered.length} delivered).`,
      entity: "SLA",
      count: otp,
      orderIds: [],
      action: "No action needed",
      at: now,
    });
  }

  const counts = {
    critical: alerts.filter((a) => a.severity === "CRITICAL").length,
    warning: alerts.filter((a) => a.severity === "WARNING").length,
    normal: alerts.filter((a) => a.severity === "NORMAL").length,
  };

  const order = { CRITICAL: 0, WARNING: 1, NORMAL: 2 } as const;
  alerts.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    alerts,
    counts,
    dataQuality: {
      duplicateRecords: dups.length,
      missingTimestampOrders: missingTs.length,
      affectedOrdersSample: [...dups.slice(0, 4).map((o) => o.id), ...missingTs.slice(0, 4).map((o) => o.id)],
    },
  };
}

/* -------------------------------- dispatch -------------------------------- */

export function getDispatchBoard(st: StoreState, f: ParsedFilters): DispatchBoard {
  const now = Date.now();
  const live = st.orders.filter(
    (o) =>
      !o.isDuplicate &&
      (!f.hubs?.length || f.hubs.includes(o.hubId)) &&
      (!f.zones?.length || f.zones.includes(o.zoneId)) &&
      (o.placedAt == null || now - o.placedAt < 36 * 60 * MINUTE)
  );
  const unassignedAll = live
    .filter((o) => o.status === "READY_FOR_DISPATCH")
    .sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0));
  const activeAll = live.filter(
    (o) =>
      o.status === "RIDER_ASSIGNED" ||
      o.status === "OUT_FOR_DELIVERY" ||
      o.status === "FAILED_DELIVERY"
  ).sort((a, b) => a.promisedAt - b.promisedAt);
  // Display slices are capped; the stat tiles must report the TRUE totals,
  // not the number of rows the table happens to render.
  const unassigned = unassignedAll.slice(0, 50).map(toRow);
  const active = activeAll.slice(0, 60).map(toRow);

  const activeByRider = buildActiveByRider(st);
  const todayKey = istDayKey(now);

  const riderBoard = st.riders.map((r) => {
    // Rider load is a property of the rider (unfiltered live window) — the
    // hub/zone filters shape the queue lists below, not the rider cards.
    const activeIds = (activeByRider.get(r.id) ?? []).map((o) => o.id);
    const availability: RiderMetrics["availability"] = !r.onDuty
      ? "OFF_DUTY"
      : activeIds.length >= r.capacityPerShift
        ? "AT_CAPACITY"
        : activeIds.length > 0
          ? "ON_DELIVERY"
          : "AVAILABLE";
    const deliveriesToday = st.orders.filter(
      (o) =>
        !o.isDuplicate &&
        o.riderId === r.id &&
        o.status === "DELIVERED" &&
        o.deliveredAt != null &&
        istDayKey(o.deliveredAt) === todayKey
    ).length;
    return {
      id: r.id,
      name: r.name,
      vehicle: r.vehicle,
      zoneName: st.zones.find((z) => z.id === r.primaryZoneId)?.name ?? r.primaryZoneId,
      availability,
      activeNow: activeIds.length,
      capacityPerShift: r.capacityPerShift,
      activeOrderIds: activeIds,
      deliveriesToday,
      rating: r.rating,
    };
  });

  const zoneWorkload = st.zones.map((z) => ({
    zone: z.name,
    active: live.filter(
      (o) =>
        o.zoneId === z.id &&
        (o.status === "RIDER_ASSIGNED" || o.status === "OUT_FOR_DELIVERY" || o.status === "FAILED_DELIVERY")
    ).length,
    unassigned: live.filter((o) => o.zoneId === z.id && o.status === "READY_FOR_DISPATCH").length,
  }));

  return {
    unassigned,
    active,
    riderBoard: riderBoard.sort((a, b) => b.activeNow - a.activeNow || a.name.localeCompare(b.name)),
    zoneWorkload,
    counts: {
      unassigned: unassignedAll.length,
      active: activeAll.length,
      availableRiders: riderBoard.filter((r) => r.availability === "AVAILABLE").length,
      onDeliveryRiders: riderBoard.filter((r) => r.availability === "ON_DELIVERY" || r.availability === "AT_CAPACITY").length,
      offDutyRiders: riderBoard.filter((r) => r.availability === "OFF_DUTY").length,
    },
  };
}

/* ---------------------------------- meta ---------------------------------- */

export function getMeta(st: StoreState): DatasetMeta {
  const bounds = st.orders.reduce(
    (acc, o) => {
      if (o.placedAt != null) {
        acc.min = Math.min(acc.min, o.placedAt);
        acc.max = Math.max(acc.max, o.placedAt);
      }
      return acc;
    },
    { min: Infinity, max: 0 }
  );
  return {
    disclaimer: DEMO_DISCLAIMER,
    generatedAt: st.anchor,
    anchorDate: new Date(st.anchor).toISOString(),
    totalOrderRows: st.orders.length,
    uniqueOrders: st.orders.filter((o) => !o.isDuplicate).length,
    hubs: st.hubs.map((h) => ({ id: h.id, name: h.name, city: h.city })),
    zones: st.zones.map((z) => ({ id: z.id, name: z.name })),
    riders: st.riders.map((r) => ({
      id: r.id,
      name: r.name,
      hubName: st.hubs.find((h) => h.id === r.hubId)?.name ?? "",
      zoneName: st.zones.find((z) => z.id === r.primaryZoneId)?.name ?? "",
      onDuty: r.onDuty,
    })),
    statuses: (Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => ({
      value: s,
      label: STATUS_LABELS[s],
    })),
    paymentMethods: ["UPI", "CARD", "COD"],
    paymentStatuses: ["PAID", "COD_PENDING", "COD_COLLECTED", "REFUNDED"],
    dateBounds: { min: bounds.min, max: bounds.max },
    counts: {
      products: PRODUCTS.length,
      riders: st.riders.length,
      hubs: st.hubs.length,
      zones: st.zones.length,
      days: 30,
    },
  };
}

/* -------------------------------- mutations ------------------------------- */

function pushUniqueEvent(order: Order, ev: JourneyEvent) {
  const last = order.journey[order.journey.length - 1];
  if (last && last.status === ev.status) {
    order.journey[order.journey.length - 1] = ev;
    return;
  }
  order.journey.push(ev);
}

function applyAssignment(st: StoreState, order: Order, riderId: string, at: number, note?: string) {
  const rider = st.riders.find((r) => r.id === riderId);
  if (!rider) throw new Error("Unknown rider");
  if (order.status !== "READY_FOR_DISPATCH" && order.status !== "RIDER_ASSIGNED") {
    throw new Error(
      `Rider can only be assigned to orders that are Ready for Dispatch or already assigned (current: ${STATUS_LABELS[order.status]})`
    );
  }
  const reassigned = order.status === "RIDER_ASSIGNED" && order.riderId && order.riderId !== riderId;
  order.riderId = riderId;
  order.riderName = rider.name;
  if (order.status === "READY_FOR_DISPATCH") {
    order.status = "RIDER_ASSIGNED";
    order.assignedAt = at;
    pushUniqueEvent(order, {
      status: "RIDER_ASSIGNED",
      at,
      note: note ?? `Assigned to ${rider.name} via Ops Console`,
    });
  } else {
    pushUniqueEvent(order, {
      status: "RIDER_ASSIGNED",
      at,
      note: note ?? (reassigned ? `Reassigned to ${rider.name} via Ops Console` : undefined),
    });
  }
}

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  ORDER_PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["READY_FOR_DISPATCH", "CANCELLED"],
  READY_FOR_DISPATCH: ["CANCELLED"],
  RIDER_ASSIGNED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED_DELIVERY"],
  FAILED_DELIVERY: ["OUT_FOR_DELIVERY", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

function applyStatusChange(
  st: StoreState,
  order: Order,
  next: OrderStatus,
  at: number,
  reason?: string,
  fromOperator = true
) {
  if (!TRANSITIONS[order.status].includes(next)) {
    throw new Error(
      `Invalid transition ${STATUS_LABELS[order.status]} → ${STATUS_LABELS[next]}`
    );
  }
  switch (next) {
    case "CONFIRMED":
      order.confirmedAt = at;
      break;
    case "PACKED":
      order.packedAt = at;
      break;
    case "READY_FOR_DISPATCH":
      order.readyAt = at;
      break;
    case "OUT_FOR_DELIVERY":
      order.dispatchedAt = at;
      if (order.status === "FAILED_DELIVERY") {
        order.attempts += 1;
        order.failedAt = null;
        order.failureReason = null;
      }
      break;
    case "DELIVERED":
      order.deliveredAt = at;
      if (order.paymentMethod === "COD") order.paymentStatus = "COD_COLLECTED";
      break;
    case "FAILED_DELIVERY":
      order.failedAt = at;
      order.failureReason = reason ?? "Customer not at home";
      break;
    case "CANCELLED":
      order.cancelledAt = at;
      order.cancellationReason = reason ?? "Customer requested change";
      // L-12: cancelling releases the rider — the order leaves the dispatch
      // board and Orders/CSV rows must show no rider for cancelled orders.
      // This single memory mutation covers BOTH the live ops path and the
      // persisted-event replay path (reapplyOpsEvents calls this same
      // function), so replayed sessions stay consistent. Rider workload
      // metrics only count RIDER_ASSIGNED / OUT_FOR_DELIVERY /
      // FAILED_DELIVERY statuses, so released riders' load numbers are
      // unaffected.
      order.riderId = null;
      order.riderName = null;
      if (order.paymentMethod !== "COD") order.paymentStatus = "REFUNDED";
      break;
  }
  order.status = next;
  const note = reason
    ? `${STATUS_LABELS[next]} via Ops Console — ${reason}${fromOperator ? "" : " (replayed)"}`
    : `${STATUS_LABELS[next]} via Ops Console${fromOperator ? "" : " (replayed)"}`;
  pushUniqueEvent(order, { status: next, at, note });
  void st;
}

export type MutationResult =
  | { ok: true; order: OrderDetail }
  | { ok: false; error: string; notFound?: boolean };

/** Live window (hours) — must match the dispatch board's live cohort. */
const LIVE_WINDOW_MS = 36 * 60 * MINUTE;

/**
 * Riders' CURRENT in-flight load (live 36h window), shared by the dispatch
 * board availability, the Riders-tab metrics and the server-side capacity
 * check so all three can never disagree.
 *
 * Terminal FAILED_DELIVERY records older than the live window are closed
 * incidents awaiting a scheduled re-attempt — counting them against
 * capacityPerShift inflated loads (e.g. 13/6) and made riders unusable even
 * though the dispatch board showed them available.
 */
function buildActiveByRider(st: StoreState): Map<string, Order[]> {
  const now = Date.now();
  const map = new Map<string, Order[]>();
  for (const o of st.orders) {
    if (o.isDuplicate || !o.riderId) continue;
    if (o.placedAt == null || now - o.placedAt >= LIVE_WINDOW_MS) continue;
    if (
      o.status === "RIDER_ASSIGNED" ||
      o.status === "OUT_FOR_DELIVERY" ||
      o.status === "FAILED_DELIVERY"
    ) {
      const arr = map.get(o.riderId) ?? [];
      arr.push(o);
      map.set(o.riderId, arr);
    }
  }
  return map;
}

function activeOrdersForRider(st: StoreState, riderId: string): Order[] {
  return buildActiveByRider(st).get(riderId) ?? [];
}

export async function assignRider(
  orderId: string,
  riderId: string,
  sessionId?: string
): Promise<MutationResult> {
  const st = await getStore();
  const order = st.orders.find((o) => o.id === orderId);
  if (!order)
    return { ok: false, error: `Order ${orderId} not found`, notFound: true };
  const rider = st.riders.find((r) => r.id === riderId);
  if (!rider)
    return { ok: false, error: `Rider ${riderId} not found`, notFound: true };
  if (order.status !== "READY_FOR_DISPATCH" && order.status !== "RIDER_ASSIGNED") {
    return {
      ok: false,
      error: `Rider can only be assigned to orders that are Ready for Dispatch or already assigned (current: ${STATUS_LABELS[order.status]})`,
    };
  }
  // Server-side duty/capacity enforcement (the UI filters eligible riders,
  // but the API must uphold the invariant on its own — a direct call can
  // otherwise assign an off-duty or at-capacity rider).
  if (!rider.onDuty) {
    return {
      ok: false,
      error: `${rider.name} (${riderId}) is off duty right now — pick an available rider from the board.`,
    };
  }
  const activeCount = activeOrdersForRider(st, riderId).length;
  if (activeCount >= rider.capacityPerShift) {
    return {
      ok: false,
      error: `${rider.name} (${riderId}) is at capacity (${activeCount}/${rider.capacityPerShift} active deliveries) — pick another rider.`,
    };
  }

  const at = Date.now();

  // Persist FIRST: the ops log row is committed before any in-memory
  // mutation, so a failed write can never leave the board changed while the
  // API reports an error. The row is rolled back if the (purely
  // deterministic) apply step still fails.
  let row;
  try {
    row = await db.lastmileOpsEvent.create({
      data: {
        orderId,
        action: "ASSIGN_RIDER",
        riderId,
        createdAt: new Date(at),
        datasetVersion: st.version,
        sessionId: sessionId ?? null,
      },
    });
  } catch (err) {
    console.error("[lastmile/store] failed to persist assignment:", err);
    return {
      ok: false,
      error: "Could not save the assignment — demo storage unavailable. Nothing was changed.",
    };
  }

  try {
    applyAssignment(st, order, riderId, at);
    return { ok: true, order: getOrderDetail(st, orderId)! };
  } catch (e) {
    await db.lastmileOpsEvent
      .delete({ where: { id: row.id } })
      .catch(() => undefined);
    return { ok: false, error: e instanceof Error ? e.message : "Assignment failed" };
  }
}

export async function changeStatus(
  orderId: string,
  next: OrderStatus,
  reason?: string,
  sessionId?: string
): Promise<MutationResult> {
  const st = await getStore();
  const order = st.orders.find((o) => o.id === orderId);
  if (!order)
    return { ok: false, error: `Order ${orderId} not found`, notFound: true };
  if (!TRANSITIONS[order.status].includes(next)) {
    return {
      ok: false,
      error: `Invalid transition ${STATUS_LABELS[order.status]} → ${STATUS_LABELS[next]}`,
    };
  }

  const at = Date.now();

  // Persist FIRST (see assignRider) — the DB commit gates the mutation.
  let row;
  try {
    row = await db.lastmileOpsEvent.create({
      data: {
        orderId,
        action: "UPDATE_STATUS",
        newStatus: next,
        reason: reason ?? null,
        createdAt: new Date(at),
        datasetVersion: st.version,
        sessionId: sessionId ?? null,
      },
    });
  } catch (err) {
    console.error("[lastmile/store] failed to persist status change:", err);
    return {
      ok: false,
      error: "Could not save the status change — demo storage unavailable. Nothing was changed.",
    };
  }

  try {
    applyStatusChange(st, order, next, at, reason);
    return { ok: true, order: getOrderDetail(st, orderId)! };
  } catch (e) {
    await db.lastmileOpsEvent
      .delete({ where: { id: row.id } })
      .catch(() => undefined);
    return { ok: false, error: e instanceof Error ? e.message : "Status change failed" };
  }
}

/* -------------------------------- CSV export ------------------------------ */

export function buildCsv(st: StoreState, f: ParsedFilters): string {
  const rows = filteredRaw(st, f);
  const header = [
    "Order ID",
    "Order Date (IST)",
    "Customer",
    "Hub",
    "Delivery Zone",
    "Item Count",
    "Products",
    "Order Value (INR)",
    "Rider",
    "Order Status",
    "Payment Method",
    "Payment Status",
    "Dispatch Time (IST)",
    "Delivery Time (IST)",
    "Expected Delivery (IST)",
    "SLA",
    "Attempts",
    "Duplicate Record",
  ];
  const ist = (ms: number | null) =>
    ms == null
      ? ""
      : new Date(ms + 5.5 * 60 * MINUTE).toISOString().replace("T", " ").slice(0, 16);
  const esc = (v: string | number | null | undefined | boolean) => {
    let s = String(v ?? "");
    // \r must be escaped too: a bare CR inside a field would corrupt the
    // row structure in strict CSV readers.
    s = /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    // L-9: CSV formula-injection guard (defense in depth). A cell starting
    // with = + - @ TAB or CR would execute as a formula/spreadsheet command
    // in Excel/LibreOffice/Sheets. The simulated catalogs cannot produce
    // such values today, but exports must be safe BY CONSTRUCTION — a
    // leading apostrophe forces the cell to be treated as text.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return s;
  };
  const lines = [header.join(",")];
  for (const o of rows) {
    const sla =
      o.status === "DELIVERED"
        ? o.deliveredAt != null && o.deliveredAt <= o.promisedAt
          ? "MET"
          : "BREACHED"
        : o.status === "CANCELLED"
          ? "N/A"
          : Date.now() > o.promisedAt
            ? "AT RISK"
            : "IN FLIGHT";
    lines.push(
      [
        o.orderNumber,
        ist(o.placedAt),
        esc(o.customerName),
        esc(o.hubName),
        esc(o.zoneName),
        o.itemCount,
        esc(o.items.map((i) => `${i.name} x${i.qty}`).join("; ")),
        o.orderValue,
        esc(o.riderName ?? "Unassigned"),
        STATUS_LABELS[o.status],
        o.paymentMethod,
        o.paymentStatus,
        ist(o.dispatchedAt),
        ist(o.deliveredAt),
        ist(o.promisedAt),
        sla,
        o.attempts,
        o.isDuplicate ? "YES" : "NO",
      ].join(",")
    );
  }
  return lines.join("\n");
}

/* -------------------------------- helpers --------------------------------- */

function istHour(ms: number): number {
  return new Date(ms + 5.5 * 60 * MINUTE).getUTCHours();
}

function dayBounds(st: StoreState, f: ParsedFilters): { start: number; end: number } {
  // L-2: the daily series must cover EXACTLY the filter window. When from/to
  // are omitted the effective window is "everything" (hourly, status, zones,
  // hubs, leaderboard, SLA breaches and cancellation reasons all operate on
  // the unfiltered list), so default the bounds to the DATASET window —
  // not to a synthetic anchor−7d window that silently dropped ~3 weeks of
  // orders and made sum(daily.orders) disagree with sum(hourly.orders).
  const dataset = st.orders.reduce(
    (acc, o) => {
      if (o.placedAt != null) {
        acc.min = Math.min(acc.min, o.placedAt);
        acc.max = Math.max(acc.max, o.placedAt);
      }
      return acc;
    },
    { min: st.anchor, max: st.anchor }
  );
  const from = f.from ?? dataset.min;
  const to = f.to ?? dataset.max;
  const startIstMidnight =
    Math.floor((from + 5.5 * 60 * MINUTE) / 86_400_000) * 86_400_000 - 5.5 * 60 * MINUTE;
  const endIstMidnight =
    Math.floor((to + 5.5 * 60 * MINUTE) / 86_400_000) * 86_400_000 - 5.5 * 60 * MINUTE;
  return { start: startIstMidnight, end: endIstMidnight };
}
