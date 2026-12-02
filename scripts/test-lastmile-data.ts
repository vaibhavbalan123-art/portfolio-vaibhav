/* Quick smoke test for the last-mile data layer (run with: bun run scripts/test-lastmile-data.ts) */
import { generateDataset, istDayKey, istMidnightUtc } from "../src/lib/lastmile/generator";
import {
  getSummary,
  getOrdersPage,
  getHubMetrics,
  getRiderMetrics,
  getAnalytics,
  getAlerts,
  getDispatchBoard,
  getMeta,
  buildCsv,
} from "../src/lib/lastmile/store";
import type { ParsedFilters } from "../src/lib/lastmile/store";

const anchor = Date.now();
console.time("generate");
const ds = generateDataset(istMidnightUtc(anchor, 0), anchor);
console.timeEnd("generate");

const unique = ds.orders.filter((o) => !o.isDuplicate);
console.log("rows:", ds.orders.length, "unique:", unique.length);
console.log("riders:", ds.riders.length, "products:", ds.products.length);

const st = { anchor, version: istDayKey(istMidnightUtc(anchor, 0)), liveSeq: 200_001, orders: ds.orders, riders: ds.riders, hubs: ds.hubs, zones: ds.zones };

const from = anchor - 7 * 86400000;
const f: ParsedFilters = { from, to: anchor };
const k = getSummary(st, f);
console.log("KPIs:", JSON.stringify(k, (kk, v) => (typeof v === "bigint" ? String(v) : v), 2));

// L-1 partition check: delivered + pending + cancelled + failedOrders == total
const partition =
  k.deliveredOrders + k.pendingOrders + k.cancelledOrders + k.failedOrders;
const partitionOk = partition === k.totalOrders;
console.log(
  `partition: ${k.deliveredOrders} + ${k.pendingOrders} + ${k.cancelledOrders} + ${k.failedOrders} = ${partition} vs total ${k.totalOrders} — ${partitionOk ? "OK" : "MISMATCH"}`
);

const page = getOrdersPage(st, { ...f, page: 1, pageSize: 5, search: "ORD-1", sort: "orderDate", dir: "desc" });
console.log("orders page:", page.total, "totalPages:", page.totalPages, "first:", page.rows[0]?.orderNumber, page.rows[0]?.status);

const hubs = getHubMetrics(st, f);
console.log("hubs:", hubs.map((h) => `${h.name} recv=${h.ordersReceived} proc=${h.ordersProcessed} sla=${h.slaCompliancePct}% cancel=${h.cancellationRatePct}%`));

const riders = getRiderMetrics(st, f);
const topRider = [...riders].sort((a, b) => b.deliveries - a.deliveries)[0];
console.log("top rider:", topRider?.name, topRider?.deliveries, "onTime", topRider?.onTimePct, "failed", topRider?.failedCount, topRider?.availability);

const analytics = getAnalytics(st, f);
console.log("hourly non-zero buckets:", analytics.hourly.filter((h) => h.orders > 0).length, "daily points:", analytics.daily.length);
console.log("cancellation reasons:", analytics.cancellationReasons.map((c) => `${c.reason}:${c.count}`).join(", "));
console.log("slaBreaches sample:", analytics.slaBreaches[0]);

const alerts = getAlerts(st, f);
console.log("alerts:", JSON.stringify(alerts.counts));
console.log("  " + alerts.alerts.map((a) => `[${a.severity}] ${a.type}: ${a.title}`).join("\n  "));

const board = getDispatchBoard(st, {});
console.log("dispatch:", JSON.stringify(board.counts), "zones:", board.zoneWorkload.map((z) => `${z.zone}: a=${z.active} u=${z.unassigned}`).join(" | "));

const meta = getMeta(st);
console.log("meta counts:", JSON.stringify(meta.counts), "bounds days:", ((meta.dateBounds.max - meta.dateBounds.min) / 86400000).toFixed(1));

const csv = buildCsv(st, f);
console.log("csv lines:", csv.split("\n").length, "header:", csv.split("\n")[0].slice(0, 80));

// data quality
const dups = ds.orders.filter((o) => o.isDuplicate).length;
const missing = unique.filter((o) => o.missingFields.length > 0).length;
console.log("duplicates:", dups, "missingTs:", missing);

// status distribution sanity
const statusCount: Record<string, number> = {};
for (const o of unique) statusCount[o.status] = (statusCount[o.status] ?? 0) + 1;
console.log("statuses:", JSON.stringify(statusCount));

// SLA sanity
const del = unique.filter((o) => o.status === "DELIVERED" && o.deliveredAt != null);
const onTime = del.filter((o) => o.deliveredAt! <= o.promisedAt).length;
console.log("delivered:", del.length, "onTime:", onTime, "pct:", ((onTime / del.length) * 100).toFixed(1));
