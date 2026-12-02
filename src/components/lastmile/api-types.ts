"use client";

/**
 * Client-side re-exports of the shared last-mile types plus the small
 * client-only union types used by the dashboard widgets.
 */

import type { SummaryKpis as LibSummaryKpis } from "@/lib/lastmile/types";

export type {
  AnalyticsPayload,
  AlertsPayload,
  CancellationPoint,
  DailyPoint,
  DatasetMeta,
  DispatchBoard,
  HubMetrics,
  HourlyPoint,
  JourneyEvent,
  LeaderboardRow,
  OpsAlert,
  Order,
  OrderDetail,
  OrderItem,
  OrderRow,
  OrderStatus,
  OrdersPage,
  PaymentMethod,
  PaymentStatus,
  RiderMetrics,
  Severity,
  SlaBreachPoint,
  StatusSlice,
  ZoneMetrics,
} from "@/lib/lastmile/types";

/**
 * Summary KPIs as served by /api/lastmile/summary. Extends the shared type
 * with `failedOrders` — the status-based count of orders closed as
 * FAILED_DELIVERY (delivered + pending + cancelled + failedOrders equals
 * totalOrders). `failedDeliveries` remains the journey-based order count of
 * orders that had at least one failed delivery attempt.
 */
export type SummaryKpis = LibSummaryKpis & { failedOrders: number };

import type { OrdersSortField } from "@/lib/lastmile/store";

/** Client alias for the sortable column ids accepted by /api/lastmile/orders. */
export type OrdersSort = OrdersSortField;

export { STATUS_LABELS } from "@/lib/lastmile/types";
