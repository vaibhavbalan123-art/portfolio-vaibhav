/**
 * Deterministic demo-data generator for the Last-Mile Operations Control
 * Centre. Produces a fully relational fictional dataset:
 *
 *   - 10,000+ unique orders across 30 days (+ ~1.3% duplicate rows to demo
 *     data-quality validation)
 *   - 8 fulfilment hubs, 5 delivery zones, 50 riders, 140+ grocery products
 *   - realistic operational exceptions: duplicate records, missing
 *     timestamps, delayed/late orders, failed deliveries with re-attempts
 *
 * Same seed => same dataset. No real-world data is used.
 */

import { createRng, type Rng } from "./rng";
import {
  AREAS_NOISE,
  FAILURE_REASONS,
  FIRST_NAMES,
  HUBS,
  LAST_NAMES,
  PRODUCTS,
  RIDER_NAMES,
  ZONES,
} from "./catalog";
import type {
  Hub,
  JourneyEvent,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  Rider,
  DeliveryZone,
} from "./types";

export const SEED = 20251107;
export const DAYS = 30;
export const BASE_DAILY_ORDERS = 352;

const MINUTE = 60_000;

export interface GeneratedDataset {
  anchor: number;
  orders: Order[];
  riders: Rider[];
  hubs: Hub[];
  zones: DeliveryZone[];
  products: Product[];
}

/* --------------------------------- riders -------------------------------- */

function generateRiders(rng: Rng): Rider[] {
  const riders: Rider[] = [];
  const hubs = HUBS;
  let n = 0;
  hubs.forEach((hub, hi) => {
    // distribute 50 riders roughly proportional to hub capacity
    const share = Math.round((hub.capacityPerDay / 10900) * 50);
    const count = hi === hubs.length - 1 ? 50 - n : Math.max(5, share);
    for (let i = 0; i < count && n < 50; i++, n++) {
      const name = RIDER_NAMES[n];
      // L-8: zone assignment is a deterministic round-robin over the hub's
      // served zones — a purely random draw gave HUB-02's ZS pool a single
      // rider (~26 orders/day vs ~39/7d median), skewing rider workload.
      // Round-robin guarantees every (hub, zone) pool ≥ 2 riders for every
      // served zone while keeping total riders at 50. The rng draw is still
      // consumed so every downstream random draw (phones, vehicles, ratings,
      // baskets, orders) stays identical to the previously audited dataset.
      rng.int(0, hub.zonesServed.length - 1);
      const zoneId = hub.zonesServed[i % hub.zonesServed.length];
      riders.push({
        id: `RID-${String(n + 1).padStart(3, "0")}`,
        name,
        phone: `+91 ${rng.int(70, 99)}${rng.int(10, 99)} ${rng.int(100000, 999999)}`,
        vehicle: rng.weighted([
          { value: "Bike" as const, weight: 60 },
          { value: "Scooter" as const, weight: 25 },
          { value: "E-Van" as const, weight: 15 },
        ]),
        hubId: hub.id,
        primaryZoneId: zoneId,
        rating: Math.round(rng.gaussian(4.55, 0.32, 3.6, 5) * 10) / 10,
        capacityPerShift: rng.weighted([
          { value: 4, weight: 55 },
          { value: 5, weight: 30 },
          { value: 6, weight: 15 },
        ]),
        onDuty: !(n % 9 === 7), // ~11% off duty, deterministic spread
        joinedAt: `202${rng.int(1, 4)}-0${rng.int(1, 9)}-${String(rng.int(1, 28)).padStart(2, "0")}`,
      });
    }
  });
  return riders;
}

/* ------------------------------ item basket ------------------------------ */

function buildBasket(rng: Rng): { items: OrderItem[]; value: number } {
  const distinct = rng.int(1, 8);
  const items: OrderItem[] = [];
  let value = 0;
  const used = new Set<number>();
  for (let i = 0; i < distinct; i++) {
    let idx = rng.int(0, PRODUCTS.length - 1);
    let guard = 0;
    while (used.has(idx) && guard++ < 8) idx = rng.int(0, PRODUCTS.length - 1);
    used.add(idx);
    const p: Product = PRODUCTS[idx];
    const qty = rng.weighted([
      { value: 1, weight: 64 },
      { value: 2, weight: 25 },
      { value: 3, weight: 11 },
    ]);
    const lineTotal = p.price * qty;
    items.push({
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      qty,
      unitPrice: p.price,
      lineTotal,
    });
    value += lineTotal;
  }
  return { items, value };
}

/* -------------------------- placed-time sampling -------------------------- */

// Hour-of-day weight profile (IST). Peaks: 8-10am, 18-21 evening.
const HOUR_WEIGHTS = [
  0.4, 0.3, 0.2, 0.15, 0.15, 0.4, 1.2, 2.6, 3.4, 2.9, 2.0, 1.7, 1.6, 1.5,
  1.4, 1.5, 2.2, 3.2, 3.8, 3.4, 2.6, 1.8, 1.1, 0.6,
];

function samplePlacedTimeInDay(rng: Rng, dayStartUtcMs: number): number {
  const total = HOUR_WEIGHTS.reduce((s, w) => s + w, 0);
  let roll = rng.next() * total;
  let hour = 0;
  for (; hour < 24; hour++) {
    roll -= HOUR_WEIGHTS[hour];
    if (roll <= 0) break;
  }
  if (hour > 23) hour = 23;
  // IST hour h corresponds to UTC (h - 5.5)
  return dayStartUtcMs + hour * 60 * MINUTE + rng.int(0, 59) * MINUTE;
}

function trafficFactor(rng: Rng, placedAt: number): number {
  const istHour = istHourOfDay(placedAt);
  const rush = (istHour >= 8 && istHour <= 11) || (istHour >= 17 && istHour <= 21);
  return rng.gaussian(rush ? 1.28 : 1.0, 0.16, 0.75, 1.9);
}

/** Hour of day in Asia/Kolkata for a UTC epoch. */
export function istHourOfDay(ms: number): number {
  const ist = new Date(ms + 5.5 * 60 * MINUTE);
  return ist.getUTCHours();
}

/** yyyy-mm-dd in Asia/Kolkata. */
export function istDayKey(ms: number): string {
  const ist = new Date(ms + 5.5 * 60 * MINUTE);
  return ist.toISOString().slice(0, 10);
}

/** UTC epoch of IST midnight for a given IST day offset from anchor. */
export function istMidnightUtc(anchor: number, dayOffset: number): number {
  const anchorIstMidnight =
    Math.floor((anchor + 5.5 * 60 * MINUTE) / 86_400_000) * 86_400_000 -
    5.5 * 60 * MINUTE;
  return anchorIstMidnight + dayOffset * 86_400_000;
}

/* ------------------------------ main engine ------------------------------ */

/**
 * Stable per-candidate seed. Every candidate order gets its own RNG derived
 * from (SEED, day, index) so its random draws are INDEPENDENT of build-time
 * control flow. Without this, clock-dependent skips below ("orders not yet
 * placed do not exist") would consume a different number of draws from a
 * shared stream on every build and scramble the identity of every later
 * order (customer, basket, hub, ID) within the same simulated day.
 */
function orderSeed(day: number, i: number): number {
  let h = SEED ^ 0x9e3779b9;
  h = Math.imul(h ^ (day + 1), 0x85ebca6b);
  h = Math.imul(h ^ (i + 1), 0xc2b2ae35);
  h ^= h >>> 16;
  return h | 0;
}

/**
 * Deterministic dataset build.
 *
 * `dayAnchor` fixes WHICH simulated 30-day window is generated (IST day
 * keyed) so order IDs, customers, baskets and promised times stay identical
 * across server restarts within the same IST day. `now` is the live clock
 * the pipeline statuses advance to, so the board reads as a live snapshot.
 *
 * Same IST day => same order IDs and identity rows (order IDs are reserved
 * per candidate slot, so a candidate that is skipped at 08:00 and built at
 * 10:00 keeps the same ID and the same customer/basket fields — only its
 * lifecycle status/timestamps legitimately advance with the clock). A new
 * IST day rolls the window forward and persisted operator events from the
 * previous window are retired by the store (dataset-version stamping).
 */
export function generateDataset(dayAnchor: number, now: number = dayAnchor): GeneratedDataset {
  const rng = createRng(SEED);
  const riders = generateRiders(rng);
  const ridersByHub = new Map<string, Rider[]>();
  for (const r of riders) {
    const list = ridersByHub.get(r.hubId) ?? [];
    list.push(r);
    ridersByHub.set(r.hubId, list);
  }

  const orders: Order[] = [];
  let seq = 100_001;
  // Candidate ordinal bookkeeping: every (day, i) slot reserves one order ID
  // up-front, so an order's ID and identity never depend on how many of its
  // predecessors were skipped because the live clock had not reached them yet.
  let ordinalBase = 0;
  const builtByOrdinal: (Order | undefined)[] = [];

  for (let day = DAYS - 1; day >= 0; day--) {
    const dayStart = istMidnightUtc(dayAnchor, -day);
    const ist = new Date(dayStart + 5.5 * 60 * MINUTE);
    const dow = ist.getUTCDay();
    const weekendFactor = dow === 0 || dow === 6 ? 1.16 : 1.0;
    const noise = rng.float(0.9, 1.1);
    const count = Math.round(BASE_DAILY_ORDERS * weekendFactor * noise);

    const dayBaseSeq = seq;
    seq += count; // reserve IDs for ALL candidates of the day, built or not

    for (let i = 0; i < count; i++) {
      const ordinal = ordinalBase + i;
      // Per-candidate RNG: skipping a "future" order consumes nothing from
      // any other order's stream (see orderSeed above).
      const orderRng = createRng(orderSeed(day, i));
      const placedAt = samplePlacedTimeInDay(orderRng, dayStart);
      if (placedAt > now - 2 * MINUTE) continue; // never in the future
      const o = buildOrder(orderRng, dayBaseSeq + i, placedAt, now, riders, ridersByHub);
      orders.push(o);
      builtByOrdinal[ordinal] = o;
    }
    ordinalBase += count;
  }

  // ---- live in-flight cohort ----
  // A 30-day pipeline advanced to a single instant leaves only a handful of
  // orders mid-flight (the stage windows are minutes wide). Seed a
  // deterministic live cohort from the most recent orders so the dispatch
  // board always shows a realistic working queue at any hour of the day.
  seedInFlightCohort(rng, orders, riders, ridersByHub, now);

  // ---- duplicate-record exceptions (data quality demo) ----
  // Source selection uses a dedicated, clock-independent RNG over the FULL
  // candidate list (by reserved ordinal). Picking from the shared stream or
  // from `orders.length` would make duplicate rows drift with the clock.
  //
  // L-4c: cloning happens AFTER the live cohort is seeded. seedInFlightCohort
  // rewinds a slice of the most recent orders (mutating status, timestamps
  // and journey) — a clone snapshot taken BEFORE that rewind kept the
  // pre-rewind state and diverged from its source. Cloning last guarantees
  // every duplicate row mirrors its source's final status/journey exactly.
  const totalCandidates = ordinalBase;
  const dupCount = Math.round(totalCandidates * 0.013);
  const dupRng = createRng(SEED ^ 0x1d0d5);
  for (let d = 0; d < dupCount; d++) {
    const src = builtByOrdinal[dupRng.int(0, totalCandidates - 1)];
    if (!src || src.isDuplicate) continue; // slot not built yet (later "today") or already cloned
    const clone: Order = {
      ...src,
      id: `${src.id}-D${d + 1}`,
      isDuplicate: true,
      duplicateOfId: src.id,
      items: src.items.map((it) => ({ ...it })),
      journey: src.journey.map((j) => ({ ...j })),
      missingFields: [...src.missingFields],
    };
    orders.push(clone);
  }

  return {
    anchor: now,
    orders,
    riders,
    hubs: HUBS,
    zones: ZONES,
    products: PRODUCTS,
  };
}

/* --------------------------- live in-flight cohort ------------------------ */

/** Target mix of the live cohort (>= 26 Ready for Dispatch at any hour). */
const IN_FLIGHT_PLAN: { status: OrderStatus; count: number }[] = [
  { status: "CONFIRMED", count: 10 },
  { status: "PACKED", count: 14 },
  { status: "READY_FOR_DISPATCH", count: 26 },
  { status: "RIDER_ASSIGNED", count: 12 },
  { status: "OUT_FOR_DELIVERY", count: 18 },
  { status: "FAILED_DELIVERY", count: 6 },
];

function seedInFlightCohort(
  rng: Rng,
  orders: Order[],
  riders: Rider[],
  ridersByHub: Map<string, Rider[]>,
  now: number
) {
  // Candidates: real recent orders (unique rows) placed before the last
  // 30 minutes, newest first. Widen the lookback if the day boundary
  // leaves too few (e.g. right after IST midnight).
  const pick = (fromMin: number) =>
    orders
      .filter(
        (o) =>
          !o.isDuplicate &&
          o.placedAt <= now - 30 * MINUTE &&
          o.placedAt >= now - fromMin * MINUTE
      )
      .sort((a, b) => b.placedAt - a.placedAt);

  let candidates = pick(6 * 60);
  if (candidates.length < 95) candidates = pick(14 * 60);
  if (candidates.length < 95) candidates = pick(30 * 24 * 60);

  let ci = 0;
  for (const plan of IN_FLIGHT_PLAN) {
    for (let k = 0; k < plan.count && ci < candidates.length; k++, ci++) {
      resetToInFlight(candidates[ci], plan.status, rng, now, riders, ridersByHub);
    }
  }
}

/** Rewind an order into a specific in-flight stage, ending at `now`. */
function resetToInFlight(
  order: Order,
  status: OrderStatus,
  rng: Rng,
  now: number,
  riders: Rider[],
  ridersByHub: Map<string, Rider[]>
) {
  order.deliveredAt = null;
  order.cancelledAt = null;
  order.failedAt = null;
  order.failureReason = null;
  order.assignedAt = null;
  order.riderId = null;
  order.riderName = null;
  order.dispatchedAt = null;
  order.readyAt = null;
  order.packedAt = null;
  order.attempts = 1;
  order.paymentStatus =
    order.paymentMethod === "COD" ? "COD_PENDING" : "PAID";

  // L-4b: monotonic rewind chain. Every stage offset (minutes before `now`)
  // is the newer stage's offset plus an independently drawn GAP, so an
  // earlier lifecycle stage can never predate a later one (the old code drew
  // each stage's ago() independently, letting e.g. readyAt land before
  // packedAt). All gaps are ≥ 4 minutes apart by construction.
  const gapC = rng.int(9, 18); // confirmed ← packed
  const gapP = rng.int(6, 14); // packed ← ready
  const gapR = rng.int(5, 12); // ready ← assigned
  const gapA = rng.int(4, 9); // assigned ← dispatched
  const gapD = rng.int(8, 16); // dispatched ← failed

  let confirmedOff = 0;
  let packedOff = 0;
  let readyOff = 0;
  let assignedOff = 0;
  let dispatchedOff = 0;
  let failedOff = 0;
  switch (status) {
    case "CONFIRMED": {
      confirmedOff = rng.int(6, 20);
      break;
    }
    case "PACKED": {
      packedOff = rng.int(5, 12);
      confirmedOff = packedOff + gapC;
      break;
    }
    case "READY_FOR_DISPATCH": {
      readyOff = rng.int(2, 38);
      packedOff = readyOff + gapP;
      confirmedOff = packedOff + gapC;
      break;
    }
    case "RIDER_ASSIGNED": {
      assignedOff = rng.int(2, 7);
      readyOff = assignedOff + gapR;
      packedOff = readyOff + gapP;
      confirmedOff = packedOff + gapC;
      break;
    }
    case "OUT_FOR_DELIVERY": {
      dispatchedOff = rng.int(3, 11);
      assignedOff = dispatchedOff + gapA;
      readyOff = assignedOff + gapR;
      packedOff = readyOff + gapP;
      confirmedOff = packedOff + gapC;
      break;
    }
    case "FAILED_DELIVERY": {
      failedOff = rng.int(4, 15);
      dispatchedOff = failedOff + gapD;
      assignedOff = dispatchedOff + gapA;
      readyOff = assignedOff + gapR;
      packedOff = readyOff + gapP;
      confirmedOff = packedOff + gapC;
      break;
    }
    default:
      return;
  }

  // Compression: the drawn staircase must fit inside the order's real age —
  // no timestamp may predate placedAt (keep ≥ 1 min above it). Cohort
  // candidates are ≥ 30 min old and the longest chain is ≤ 84 min with ≥ 4
  // min gaps, so the worst-case scale (~0.35) still leaves > 1 min between
  // adjacent stages: the timestamps stay strictly monotonic after scaling.
  const budget = Math.max(5, (now - order.placedAt) / MINUTE - 1);
  const scale = confirmedOff > budget ? budget / confirmedOff : 1;
  const at = (off: number) => Math.round(now - off * scale * MINUTE);

  order.confirmedAt = at(confirmedOff);
  if (packedOff > 0) order.packedAt = at(packedOff);
  if (readyOff > 0) order.readyAt = at(readyOff);
  if (assignedOff > 0) order.assignedAt = at(assignedOff);
  if (dispatchedOff > 0) order.dispatchedAt = at(dispatchedOff);
  if (failedOff > 0) {
    order.failedAt = at(failedOff);
    order.failureReason = rng.pick(FAILURE_REASONS);
  }

  if (status === "RIDER_ASSIGNED" || status === "OUT_FOR_DELIVERY" || status === "FAILED_DELIVERY") {
    const hubPool = ridersByHub.get(order.hubId) ?? riders;
    const dutyPool = hubPool.filter((r) => r.onDuty);
    assignRiderTo(order, dutyPool.length ? dutyPool : hubPool, rng);
  }

  order.status = status;
  buildJourney(order);
}

function buildOrder(
  rng: Rng,
  seq: number,
  placedAt: number,
  anchor: number,
  riders: Rider[],
  ridersByHub: Map<string, Rider[]>
): Order {
  // zone & hub
  const zone = rng.weighted([
    { value: ZONES[0], weight: 22 },
    { value: ZONES[1], weight: 21 },
    { value: ZONES[2], weight: 18 },
    { value: ZONES[3], weight: 23 },
    { value: ZONES[4], weight: 16 },
  ]);
  const servingHubs = HUBS.filter((h) => h.zonesServed.includes(zone.id));
  const hub = rng.weighted(
    servingHubs.map((h) => ({ value: h, weight: h.capacityPerDay }))
  );

  const express = rng.chance(0.16);
  const slaMinutes = express ? Math.round(zone.slaMinutes * 0.72) : zone.slaMinutes;
  const promisedAt = placedAt + slaMinutes * MINUTE;

  const customerName = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
  const areaName = `${rng.pick(zone.areas)} ${rng.pick(AREAS_NOISE)} ${rng.int(1, 60)}`;

  const { items, value } = buildBasket(rng);
  const deliveryFee = value >= 499 ? 0 : 25;
  const expressFee = express ? 29 : 0;
  const orderValue = Math.round(value + deliveryFee + expressFee);

  const paymentMethod: PaymentMethod = rng.weighted([
    { value: "UPI" as const, weight: 48 },
    { value: "CARD" as const, weight: 22 },
    { value: "COD" as const, weight: 30 },
  ]);

  const order: Order = {
    id: `ORD-${seq}`,
    orderNumber: `ORD-${seq}`,
    isDuplicate: false,
    duplicateOfId: null,
    placedAt,
    confirmedAt: null,
    packedAt: null,
    readyAt: null,
    assignedAt: null,
    dispatchedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    failedAt: null,
    promisedAt,
    slaMinutes,
    status: "ORDER_PLACED",
    customerName,
    customerPhone: `+91 ${rng.int(70, 99)}${rng.int(10, 99)} ${rng.int(100000, 999999)}`,
    customerArea: areaName,
    hubId: hub.id,
    hubName: hub.name,
    zoneId: zone.id,
    zoneName: zone.name,
    items,
    itemCount: items.reduce((s, it) => s + it.qty, 0),
    orderValue,
    riderId: null,
    riderName: null,
    paymentMethod,
    paymentStatus: paymentMethod === "COD" ? "COD_PENDING" : "PAID",
    cancellationReason: null,
    failureReason: null,
    attempts: 1,
    express,
    journey: [],
    missingFields: [],
  };

  const elapsed = anchor - placedAt;
  const hubPool = ridersByHub.get(hub.id) ?? riders;
  const zonePool = hubPool.filter((r) => r.primaryZoneId === zone.id);
  const travel = () =>
    Math.max(
      9,
      Math.round(
        zone.baseDeliveryMinutes *
          trafficFactor(rng, placedAt) *
          rng.float(0.85, 1.25) *
          (express ? 0.78 : 1)
      )
    );

  const inProgress = elapsed < 9 * 60 * MINUTE && rng.chance(0.94);

  if (!inProgress) {
    // -------- terminal lifecycle --------
    const roll = rng.next();
    if (roll < 0.055) {
      buildCancelled(rng, order);
    } else if (roll < 0.055 + 0.025) {
      buildFailedTerminal(rng, order, travel, zonePool.length ? zonePool : hubPool);
    } else {
      buildDelivered(rng, order, travel, zonePool.length ? zonePool : hubPool);
    }
  } else {
    buildInProgress(rng, order, anchor, travel, zonePool.length ? zonePool : hubPool);
  }

  applyMissingTimestamps(rng, order);
  buildJourney(order);
  return order;
}

/* ------------------------- lifecycle constructors ------------------------- */

function assignRiderTo(order: Order, pool: Rider[], rng: Rng) {
  const r = pool[rng.int(0, pool.length - 1)];
  order.riderId = r.id;
  order.riderName = r.name;
}

function buildDelivered(
  rng: Rng,
  order: Order,
  travel: () => number,
  pool: Rider[]
) {
  order.confirmedAt = order.placedAt + rng.int(1, 5) * MINUTE;
  order.packedAt =
    order.confirmedAt + Math.round(rng.int(4, 18) * MINUTE * pickHub(order).processingFactor);
  order.readyAt = order.packedAt + rng.int(1, 6) * MINUTE;
  order.assignedAt = order.readyAt + Math.round(expo(rng, 7, 1, 34) * MINUTE);
  order.dispatchedAt = order.assignedAt + rng.int(2, 8) * MINUTE;
  assignRiderTo(order, pool, rng);
  const t1 = travel();
  let deliveredAt = order.dispatchedAt + t1 * MINUTE;

  const hadFailure = rng.chance(0.028);
  if (hadFailure) {
    order.failedAt = deliveredAt;
    order.status = "FAILED_DELIVERY"; // temporarily; may re-attempt below
    order.failureReason = rng.pick(FAILURE_REASONS);
    order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : order.paymentStatus;
    if (rng.chance(0.72)) {
      // successful re-attempt.
      // L-4a: the singular timestamp fields keep the FIRST attempt
      // (assignedAt/dispatchedAt); only `deliveredAt` moves to the final
      // delivery. buildJourney() therefore emits
      // ... → OUT_FOR_DELIVERY → FAILED_DELIVERY → DELIVERED in strict
      // chronological order (the old code overwrote assignedAt/dispatchedAt
      // with re-attempt times, placing FAILED_DELIVERY before events that
      // happened earlier).
      const a2 = order.failedAt + Math.round(expo(rng, 34, 12, 95) * MINUTE);
      deliveredAt = a2 + rng.int(3, 9) * MINUTE + Math.max(8, Math.round(travel() * 0.9)) * MINUTE;
      order.deliveredAt = deliveredAt;
      order.status = "DELIVERED";
      order.attempts = 2;
      order.paymentStatus =
        order.paymentMethod === "COD"
          ? rng.chance(0.95)
            ? "COD_COLLECTED"
            : "COD_PENDING"
          : "PAID";
    }
  } else {
    order.deliveredAt = deliveredAt;
    order.status = "DELIVERED";
    order.paymentStatus =
      order.paymentMethod === "COD"
        ? rng.chance(0.95)
          ? "COD_COLLECTED"
          : "COD_PENDING"
        : "PAID";
  }
}

function buildFailedTerminal(
  rng: Rng,
  order: Order,
  travel: () => number,
  pool: Rider[]
) {
  order.confirmedAt = order.placedAt + rng.int(1, 5) * MINUTE;
  order.packedAt =
    order.confirmedAt + Math.round(rng.int(4, 18) * MINUTE * pickHub(order).processingFactor);
  order.readyAt = order.packedAt + rng.int(1, 6) * MINUTE;
  order.assignedAt = order.readyAt + Math.round(expo(rng, 7, 1, 30) * MINUTE);
  order.dispatchedAt = order.assignedAt + rng.int(2, 8) * MINUTE;
  assignRiderTo(order, pool, rng);
  order.failedAt = order.dispatchedAt + travel() * MINUTE;
  order.status = "FAILED_DELIVERY";
  order.failureReason = rng.pick(FAILURE_REASONS);
  order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : order.paymentStatus;
}

function buildCancelled(rng: Rng, order: Order) {
  const pick = (p: number) => rng.chance(p);
  if (pick(0.1)) {
    // cancelled right after placement (duplicate/payment)
    order.status = "CANCELLED";
    order.cancelledAt = order.placedAt + rng.int(1, 3) * MINUTE;
    order.cancellationReason = rng.weighted([
      { value: "Duplicate order placed", weight: 45 },
      { value: "Payment verification failed", weight: 35 },
      { value: "Customer requested change", weight: 20 },
    ]);
    order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : "REFUNDED";
    return;
  }
  order.confirmedAt = order.placedAt + rng.int(1, 5) * MINUTE;
  if (pick(0.32)) {
    order.status = "CANCELLED";
    order.cancelledAt = order.confirmedAt + rng.int(2, 12) * MINUTE;
    order.cancellationReason = rng.weighted([
      { value: "Customer unavailable", weight: 30 },
      { value: "Customer requested change", weight: 25 },
      { value: "Payment verification failed", weight: 25 },
      { value: "Address not serviceable", weight: 20 },
    ]);
    order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : "REFUNDED";
    return;
  }
  order.packedAt =
    order.confirmedAt + Math.round(rng.int(4, 18) * MINUTE * pickHub(order).processingFactor);
  if (pick(0.3)) {
    order.status = "CANCELLED";
    order.cancelledAt = order.packedAt + rng.int(2, 10) * MINUTE;
    order.cancellationReason = rng.weighted([
      { value: "Out of stock at hub", weight: 55 },
      { value: "Hub capacity overflow", weight: 20 },
      { value: "Customer requested change", weight: 25 },
    ]);
    order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : "REFUNDED";
    return;
  }
  order.readyAt = order.packedAt + rng.int(1, 6) * MINUTE;
  if (pick(0.45)) {
    order.status = "CANCELLED";
    order.cancelledAt = order.readyAt + rng.int(3, 16) * MINUTE;
    order.cancellationReason = rng.weighted([
      { value: "Out of stock at hub", weight: 40 },
      { value: "Weather disruption", weight: 20 },
      { value: "Customer unavailable", weight: 40 },
    ]);
    order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : "REFUNDED";
    return;
  }
  order.assignedAt = order.readyAt + rng.int(2, 9) * MINUTE;
  order.status = "CANCELLED";
  order.cancelledAt = order.assignedAt + rng.int(2, 14) * MINUTE;
  order.cancellationReason = rng.weighted([
    { value: "Customer unavailable", weight: 55 },
    { value: "Weather disruption", weight: 25 },
    { value: "Address not serviceable", weight: 20 },
  ]);
  order.paymentStatus = order.paymentMethod === "COD" ? "COD_PENDING" : "REFUNDED";
}

function buildInProgress(
  rng: Rng,
  order: Order,
  anchor: number,
  travel: () => number,
  pool: Rider[]
) {
  const hubFactor = pickHub(order).processingFactor;
  order.confirmedAt = order.placedAt + rng.int(1, 5) * MINUTE;
  const packedEta = order.confirmedAt + Math.round(rng.int(4, 18) * MINUTE * hubFactor);
  const readyEta = packedEta + rng.int(1, 6) * MINUTE;

  if (anchor < order.confirmedAt) {
    order.confirmedAt = null;
    order.status = "ORDER_PLACED";
    return;
  }
  if (anchor < packedEta) {
    order.status = "CONFIRMED";
    return;
  }
  order.packedAt = Math.min(packedEta, anchor);
  if (anchor < readyEta) {
    order.status = "PACKED";
    return;
  }
  order.readyAt = Math.min(readyEta, anchor);

  // stuck-unassigned queue (some exceed 12 min -> dispatch alerts)
  const queueMin = rng.chance(0.14) ? rng.int(13, 42) : Math.round(expo(rng, 6, 1, 12));
  const assignEta = order.readyAt + queueMin * MINUTE;
  if (anchor < assignEta) {
    order.status = "READY_FOR_DISPATCH";
    return; // waiting for a rider
  }
  order.assignedAt = Math.min(assignEta, anchor);
  assignRiderTo(order, pool, rng);

  const dispatchEta = order.assignedAt + rng.int(2, 8) * MINUTE;
  if (anchor < dispatchEta) {
    order.status = "RIDER_ASSIGNED";
    return;
  }
  order.dispatchedAt = Math.min(dispatchEta, anchor);

  // a few fresh failed deliveries awaiting re-attempt
  if (rng.chance(0.05)) {
    const failEta = order.dispatchedAt + Math.round(travel() * 0.8) * MINUTE;
    if (failEta <= anchor) {
      order.failedAt = failEta;
      order.status = "FAILED_DELIVERY";
      order.failureReason = rng.pick(FAILURE_REASONS);
      return;
    }
  }

  const deliveredEta = order.dispatchedAt + travel() * MINUTE;
  if (anchor < deliveredEta) {
    order.status = "OUT_FOR_DELIVERY";
    return;
  }
  order.deliveredAt = Math.min(deliveredEta, anchor);
  order.status = "DELIVERED";
  order.paymentStatus =
    order.paymentMethod === "COD"
      ? rng.chance(0.9)
        ? "COD_COLLECTED"
        : "COD_PENDING"
      : "PAID";
}

/* ----------------------------- data-quality ------------------------------ */

function applyMissingTimestamps(rng: Rng, order: Order) {
  if (!rng.chance(0.009)) return;
  const candidates: (keyof Order)[] = [
    "confirmedAt",
    "packedAt",
    "readyAt",
    "assignedAt",
    "dispatchedAt",
  ];
  const field = rng.pick(candidates) as string;
  if ((order as unknown as Record<string, unknown>)[field] != null) {
    (order as unknown as Record<string, number | null>)[field] = null;
    order.missingFields.push(field);
    if (rng.chance(0.25)) {
      const field2 = rng.pick(candidates) as string;
      if (
        field2 !== field &&
        (order as unknown as Record<string, unknown>)[field2] != null
      ) {
        (order as unknown as Record<string, number | null>)[field2] = null;
        order.missingFields.push(field2);
      }
    }
  }
}

/* -------------------------------- journey -------------------------------- */

/**
 * GENERATOR INVARIANTS (asserted by the backend verification script and
 * exercised on every `bun run scripts/test-lastmile-data.ts` run):
 *
 * 1. Chronological journeys — for EVERY order, `journey` timestamps are
 *    non-decreasing in array order. This holds because each singular
 *    timestamp field is strictly later than the previous lifecycle stage
 *    (buildOrder chains them; resetToInFlight builds a monotonic rewind
 *    staircase, see L-4b) and buildJourney() emits events in lifecycle
 *    order: PLACED → CONFIRMED → PACKED → READY → RIDER_ASSIGNED →
 *    OUT_FOR_DELIVERY → FAILED_DELIVERY → DELIVERED/CANCELLED.
 *    Re-attempted deliveries keep assignedAt/dispatchedAt at the FIRST
 *    attempt and move only deliveredAt to the final delivery (L-4a), so
 *    FAILED_DELIVERY sits between the first OUT_FOR_DELIVERY and DELIVERED.
 * 2. Duplicate mirror — every duplicate row is cloned AFTER the live
 *    in-flight cohort rewinds its candidates (L-4c), so a duplicate's
 *    status/journey always matches its source at build time.
 * 3. Determinism — same SEED + same IST day ⇒ identical dataset (per-candidate
 *    RNG streams; the cohort/duplicate builders draw from streams that run
 *    after the per-order streams).
 */
function pushEvent(journey: JourneyEvent[], status: OrderStatus, at: number | null, note?: string) {
  journey.push({ status, at, ...(note ? { note } : undefined) });
}

export function buildJourney(order: Order) {
  const j: JourneyEvent[] = [];
  pushEvent(j, "ORDER_PLACED", order.placedAt);
  if (order.confirmedAt !== null || order.missingFields.includes("confirmedAt"))
    pushEvent(j, "CONFIRMED", order.confirmedAt);
  if (order.packedAt !== null || order.missingFields.includes("packedAt"))
    pushEvent(j, "PACKED", order.packedAt);
  if (order.readyAt !== null || order.missingFields.includes("readyAt"))
    pushEvent(j, "READY_FOR_DISPATCH", order.readyAt);
  if (order.assignedAt !== null)
    pushEvent(j, "RIDER_ASSIGNED", order.assignedAt, order.riderName ? `Assigned to ${order.riderName}` : undefined);
  if (order.dispatchedAt !== null || order.missingFields.includes("dispatchedAt"))
    pushEvent(j, "OUT_FOR_DELIVERY", order.dispatchedAt);
  if (order.failedAt !== null)
    pushEvent(j, "FAILED_DELIVERY", order.failedAt, order.failureReason ?? undefined);
  if (order.status === "DELIVERED")
    pushEvent(
      j,
      "DELIVERED",
      order.deliveredAt,
      // L-4a: a delivered order that shows a FAILED_DELIVERY event reached
      // the doorstep on a later re-attempt — say so on the timeline.
      order.failedAt !== null && order.attempts > 1
        ? `Delivered on re-attempt ${order.attempts}`
        : undefined
    );
  if (order.status === "CANCELLED")
    pushEvent(j, "CANCELLED", order.cancelledAt, order.cancellationReason ?? undefined);
  // NOTE: a terminal FAILED_DELIVERY order is already covered by the
  // failedAt push above — pushing again here duplicated the timeline event
  // for every terminal failure (fixed during the audit).
  order.journey = j;
}

/* -------------------------------- helpers -------------------------------- */

function pickHub(order: Order) {
  return HUBS.find((h) => h.id === order.hubId) ?? HUBS[0];
}

/** Exponential-ish distribution clamped — simulates queue waits. */
function expo(rng: Rng, mean: number, min: number, max: number): number {
  const u = Math.max(rng.next(), 1e-9);
  const v = -Math.log(1 - u) * mean;
  return Math.min(max, Math.max(min, v));
}

export function riderNameFor(riders: Rider[], id: string | null): string | null {
  if (!id) return null;
  return riders.find((r) => r.id === id)?.name ?? null;
}

/* ------------------------------ live injects ------------------------------ */

/**
 * Creates a fresh order placed "just now" for the Simulate-new-orders demo
 * control. Deterministic given the rng; the caller supplies a non-deterministic
 * rng so repeated clicks inject different orders. The order starts CONFIRMED;
 * the store may advance it a stage or two so the dispatch board feels live.
 */
export function makeLiveOrder(
  rng: Rng,
  seq: number,
  now: number,
  riders: Rider[],
  ridersByHub: Map<string, Rider[]>
): Order {
  const order = buildOrder(rng, seq, now - rng.int(0, 2) * MINUTE, now, riders, ridersByHub);
  order.confirmedAt = Math.max(order.placedAt, now - 2 * MINUTE);
  order.status = "CONFIRMED";
  buildJourney(order);
  return order;
}
