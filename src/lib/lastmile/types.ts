/**
 * Project 7 — Retail E-commerce & Last-Mile Operations Control Centre
 * Shared type definitions for the simulated last-mile dataset.
 *
 * All data is fictional and generated deterministically. No real company
 * or customer data is used anywhere in this module.
 */

export type OrderStatus =
  | "ORDER_PLACED"
  | "CONFIRMED"
  | "PACKED"
  | "READY_FOR_DISPATCH"
  | "RIDER_ASSIGNED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "FAILED_DELIVERY";

export type PaymentMethod = "UPI" | "CARD" | "COD";

export type PaymentStatus =
  | "PAID"
  | "COD_PENDING"
  | "COD_COLLECTED"
  | "REFUNDED";

export type Severity = "CRITICAL" | "WARNING" | "NORMAL";

export type AlertType =
  | "LATE_DELIVERY"
  | "UNASSIGNED_ORDER"
  | "PENDING_THRESHOLD"
  | "FAILED_DELIVERY"
  | "HUB_DELAY"
  | "CANCELLATION_SPIKE"
  | "DUPLICATE_RECORD"
  | "MISSING_TIMESTAMP"
  | "SLA_HEALTHY";

export interface Hub {
  id: string;
  name: string;
  city: string;
  zonesServed: string[];
  capacityPerDay: number;
  processingFactor: number; // >1 = slower picking
  staffCount: number;
  openedYear: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  baseDeliveryMinutes: number;
  avgDistanceKm: number;
  slaMinutes: number;
  areas: string[];
}

export interface Rider {
  id: string;
  name: string;
  phone: string;
  vehicle: "Bike" | "Scooter" | "E-Van";
  hubId: string;
  primaryZoneId: string;
  rating: number;
  capacityPerShift: number;
  onDuty: boolean;
  joinedAt: string; // ISO date
}

export interface Product {
  sku: string;
  name: string;
  category: string;
  unit: string;
  price: number; // INR
}

export interface OrderItem {
  sku: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface JourneyEvent {
  status: OrderStatus;
  at: number | null; // epoch ms; null simulates a missing timestamp
  note?: string;
}

export interface Order {
  id: string; // unique row id (duplicates get a -D suffix)
  orderNumber: string; // business key, shared by duplicate rows
  isDuplicate: boolean;
  duplicateOfId: string | null;
  placedAt: number; // always present; other timestamps may be missing
  confirmedAt: number | null;
  packedAt: number | null;
  readyAt: number | null;
  assignedAt: number | null;
  dispatchedAt: number | null;
  deliveredAt: number | null;
  cancelledAt: number | null;
  failedAt: number | null;
  promisedAt: number; // expected delivery time (SLA deadline)
  slaMinutes: number;
  status: OrderStatus;
  customerName: string;
  customerPhone: string;
  customerArea: string;
  hubId: string;
  hubName: string;
  zoneId: string;
  zoneName: string;
  items: OrderItem[];
  itemCount: number;
  orderValue: number;
  riderId: string | null;
  riderName: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  cancellationReason: string | null;
  failureReason: string | null;
  attempts: number;
  express: boolean;
  journey: JourneyEvent[];
  missingFields: string[]; // simulated data-quality gaps
}

/* ---------------------------- API payload types --------------------------- */

export interface DateRange {
  from: number; // epoch ms (inclusive)
  to: number; // epoch ms (inclusive)
}

export interface OpsFilters extends Partial<DateRange> {
  hubs?: string[];
  zones?: string[];
  statuses?: OrderStatus[];
}

export interface SummaryKpis {
  totalOrders: number;
  deliveredOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
  avgOrderValue: number;
  onTimePct: number;
  avgDeliveryMinutes: number;
  deltas: {
    totalOrders: number | null;
    deliveredOrders: number | null;
    pendingOrders: number | null;
    cancelledOrders: number | null;
    totalRevenue: number | null;
    avgOrderValue: number | null;
    onTimePct: number | null;
    avgDeliveryMinutes: number | null;
  };
  failedDeliveries: number;
  /** CURRENT status is FAILED_DELIVERY (status partition; see getSummary). */
  failedOrders: number;
  duplicateRecords: number;
  missingTimestampOrders: number;
  lateDeliveries: number;
}

export interface OrderRow {
  id: string;
  orderNumber: string;
  isDuplicate: boolean;
  orderDate: number | null;
  customer: string;
  hub: string;
  zone: string;
  productCount: number;
  productSummary: string;
  orderValue: number;
  rider: string | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  dispatchTime: number | null;
  deliveryTime: number | null;
  promisedAt: number;
  slaMet: boolean | null; // null = not delivered yet
  items: OrderItem[];
  itemCount: number;
}

export interface OrdersPage {
  rows: OrderRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OrderDetail extends Order {
  slaStatus: "MET" | "BREACHED" | "AT_RISK" | "IN_FLIGHT" | "NOT_APPLICABLE";
  actualDeliveryMinutes: number | null;
  expectedDeliveryMinutes: number | null;
  journeyWithOps: JourneyEvent[];
}

export interface RiderMetrics {
  id: string;
  name: string;
  vehicle: string;
  hubName: string;
  zoneName: string;
  rating: number;
  onDuty: boolean;
  deliveries: number;
  avgDeliveryMinutes: number;
  onTimePct: number;
  failedCount: number;
  activeNow: number;
  capacityPerShift: number;
  utilizationPct: number;
  availability: "AVAILABLE" | "ON_DELIVERY" | "AT_CAPACITY" | "OFF_DUTY";
  zoneBreakdown: { zone: string; deliveries: number; onTimePct: number }[];
}

export interface HubMetrics {
  id: string;
  name: string;
  city: string;
  staffCount: number;
  ordersReceived: number;
  ordersProcessed: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  avgProcessingMinutes: number;
  slaCompliancePct: number;
  cancellationRatePct: number;
}

export interface ZoneMetrics {
  id: string;
  name: string;
  orders: number;
  delivered: number;
  onTimePct: number;
  avgDeliveryMinutes: number;
  cancelled: number;
  failed: number;
  revenue: number;
  activeRiders: number;
  unassigned: number;
}

export interface HourlyPoint {
  hour: number; // 0-23
  label: string;
  orders: number;
  revenue: number;
}

export interface DailyPoint {
  date: string; // yyyy-mm-dd
  label: string;
  orders: number;
  revenue: number;
  delivered: number;
  cancelled: number;
  /**
   * null when the day has orders but ZERO delivered (0/0 denominator) —
   * a 0% would read as "everything late". Days with no orders stay 0.
   */
  onTimePct: number | null;
}

export interface StatusSlice {
  status: OrderStatus;
  label: string;
  count: number;
}

export interface SlaBreachPoint {
  hub: string;
  onTime: number;
  breached: number;
  breachRatePct: number;
  avgDelayMinutes: number;
}

export interface CancellationPoint {
  reason: string;
  count: number;
  pct: number;
}

export interface LeaderboardRow {
  rank: number;
  riderId: string;
  rider: string;
  zone: string;
  deliveries: number;
  onTimePct: number;
  avgDeliveryMinutes: number;
  revenue: number;
}

export interface AnalyticsPayload {
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  zones: ZoneMetrics[];
  hubs: HubMetrics[];
  leaderboard: LeaderboardRow[];
  statusDistribution: StatusSlice[];
  slaBreaches: SlaBreachPoint[];
  cancellationReasons: CancellationPoint[];
}

export interface OpsAlert {
  id: string;
  severity: Severity;
  type: AlertType;
  title: string;
  detail: string;
  entity: string;
  count: number;
  orderIds: string[];
  action: string;
  at: number;
}

export interface AlertsPayload {
  alerts: OpsAlert[];
  counts: { critical: number; warning: number; normal: number };
  dataQuality: {
    duplicateRecords: number;
    missingTimestampOrders: number;
    affectedOrdersSample: string[];
  };
}

export interface DispatchBoard {
  unassigned: OrderRow[];
  active: OrderRow[];
  riderBoard: {
    id: string;
    name: string;
    vehicle: string;
    zoneName: string;
    availability: RiderMetrics["availability"];
    activeNow: number;
    capacityPerShift: number;
    activeOrderIds: string[];
    deliveriesToday: number;
    rating: number;
  }[];
  zoneWorkload: { zone: string; active: number; unassigned: number }[];
  counts: {
    unassigned: number;
    active: number;
    availableRiders: number;
    onDeliveryRiders: number;
    offDutyRiders: number;
  };
}

export interface DatasetMeta {
  disclaimer: string;
  generatedAt: number;
  anchorDate: string;
  totalOrderRows: number;
  uniqueOrders: number;
  hubs: { id: string; name: string; city: string }[];
  zones: { id: string; name: string }[];
  riders: { id: string; name: string; hubName: string; zoneName: string; onDuty: boolean }[];
  statuses: { value: OrderStatus; label: string }[];
  paymentMethods: PaymentMethod[];
  paymentStatuses: PaymentStatus[];
  dateBounds: { min: number; max: number };
  counts: { products: number; riders: number; hubs: number; zones: number; days: number };
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  ORDER_PLACED: "Order Placed",
  CONFIRMED: "Confirmed",
  PACKED: "Packed",
  READY_FOR_DISPATCH: "Ready for Dispatch",
  RIDER_ASSIGNED: "Rider Assigned",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  FAILED_DELIVERY: "Failed Delivery",
};

export const ACTIVE_STATUSES: OrderStatus[] = [
  "ORDER_PLACED",
  "CONFIRMED",
  "PACKED",
  "READY_FOR_DISPATCH",
  "RIDER_ASSIGNED",
  "OUT_FOR_DELIVERY",
];

export const PIPELINE_FLOW: OrderStatus[] = [
  "ORDER_PLACED",
  "CONFIRMED",
  "PACKED",
  "READY_FOR_DISPATCH",
  "RIDER_ASSIGNED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const DEMO_DISCLAIMER =
  "Portfolio Demonstration — All data is simulated. No real company or customer data is used.";
