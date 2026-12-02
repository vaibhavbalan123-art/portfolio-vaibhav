"use client";

/**
 * Order detail dialog — journey tracker, SLA panel, order info and items.
 * Opens from the Orders tab when a row is activated. Fetches its own data
 * via useOrderDetail (the hook is disabled while orderId is null).
 */

import * as React from "react";
import {
  Bike,
  Box,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  PackageSearch,
  PackageX,
  ShoppingBag,
  UserCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOrderDetail } from "../api";
import type { OrderStatus } from "../api-types";
import {
  EmptyState,
  ErrorState,
  LoadingBlock,
  PaymentBadge,
  SlaBadge,
  StatusBadge,
  statusLabel,
} from "../ui";
import { fmtDateTime, fmtINR, fmtMinutes } from "../format";

/* ------------------------- journey status styling ------------------------- */

const JOURNEY_STYLES: Record<OrderStatus, { icon: LucideIcon; color: string }> = {
  ORDER_PLACED: { icon: ShoppingBag, color: "#d1d5db" },
  CONFIRMED: { icon: CheckCircle2, color: "#facc15" },
  PACKED: { icon: Box, color: "#a855f7" },
  READY_FOR_DISPATCH: { icon: PackageSearch, color: "#2dd4bf" },
  RIDER_ASSIGNED: { icon: UserCheck, color: "#fbbf24" },
  OUT_FOR_DELIVERY: { icon: Bike, color: "#fb923c" },
  DELIVERED: { icon: PackageCheck, color: "#34d399" },
  CANCELLED: { icon: XCircle, color: "#a1a1aa" },
  FAILED_DELIVERY: { icon: PackageX, color: "#f87171" },
};

/* -------------------------------- helpers -------------------------------- */

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
      {children}
    </p>
  );
}

function SlaCell({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="lm-inset rounded-lg p-3">
      <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{label}</p>
      <p className="mt-1 text-sm font-semibold text-[var(--text-strong)]">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-[var(--text-dim)]">{hint}</p> : null}
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b pb-2" style={{ borderColor: "var(--line-faint)" }}>
      <span className="shrink-0 text-[var(--text-dim)]">{label}</span>
      <span className="min-w-0 text-right text-[var(--text-mid)]">{children}</span>
    </div>
  );
}

function TintedRow({
  tone,
  label,
  children,
}: {
  tone: "red" | "amber";
  label: string;
  children: React.ReactNode;
}) {
  const style =
    tone === "red"
      ? { background: "#ef44440d", borderColor: "#ef444433", labelColor: "#f87171" }
      : { background: "#f59e0b0d", borderColor: "#f59e0b40", labelColor: "#fbbf24" };
  return (
    <div
      className="rounded-lg border px-3 py-2 sm:col-span-2"
      style={{ background: style.background, borderColor: style.borderColor }}
    >
      <span className="font-semibold" style={{ color: style.labelColor }}>
        {label}:{" "}
      </span>
      <span className="text-[var(--text-mid)]">{children}</span>
    </div>
  );
}

/* ------------------------------ main component ---------------------------- */

export function OrderDetailDialog({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  const query = useOrderDetail(orderId);
  const open = orderId != null;
  const detail = query.data;
  const journey = detail?.journeyWithOps ?? [];
  const itemsTotal = detail ? detail.items.reduce((sum, it) => sum + it.lineTotal, 0) : 0;
  const notFound =
    query.isError && /(404|not found)/i.test(query.error.message);

  // Hooks always run (the query hook is null-safe); render nothing when closed.
  if (!open) return null;

  let body: React.ReactNode = null;
  if (query.isPending) {
    body = <LoadingBlock rows={6} />;
  } else if (query.isError) {
    body = notFound ? (
      <EmptyState
        title="Order not found"
        hint="This order may be outside the current dataset window or has been removed from the simulated feed."
        icon={<ClipboardList className="h-7 w-7" aria-hidden="true" />}
      />
    ) : (
      <ErrorState
        message={query.error.message}
        onRetry={() => {
          query.refetch();
        }}
      />
    );
  } else if (detail) {
    body = (
      <div className="space-y-5">
        {/* ------------------------- journey tracker ------------------------- */}
        <section aria-label="Journey tracker">
          <SectionLabel>Journey tracker</SectionLabel>
          {journey.length === 0 ? (
            <EmptyState
              title="No journey events recorded"
              hint="The order has no tracked status transitions in the simulated feed yet."
              icon={<ClipboardList className="h-7 w-7" aria-hidden="true" />}
            />
          ) : (
            <ol className="lm-inset rounded-xl p-3 sm:p-4">
              {journey.map((ev, i) => {
                const isCurrent = i === journey.length - 1;
                const s = JOURNEY_STYLES[ev.status];
                const Icon = s.icon;
                return (
                  <li key={`${ev.status}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
                    {!isCurrent ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-[15px] top-8 w-0 border-l border-dashed"
                        style={{ borderColor: "var(--line)" }}
                      />
                    ) : null}
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
                      style={{
                        background: isCurrent ? `${s.color}22` : `${s.color}12`,
                        borderColor: isCurrent ? `${s.color}55` : "var(--line)",
                      }}
                    >
                      <Icon className="h-4 w-4" style={{ color: s.color }} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span
                          className={
                            isCurrent
                              ? "text-xs font-semibold text-[var(--text-strong)]"
                              : "text-xs font-medium text-[var(--text-mid)]"
                          }
                        >
                          {statusLabel(ev.status)}
                        </span>
                        {ev.at != null ? (
                          <span className="text-[11px] tabular-nums text-[var(--text-soft)]">
                            {fmtDateTime(ev.at)}
                          </span>
                        ) : (
                          <span className="lm-badge" style={{ background: "#f59e0b1a", color: "#fbbf24" }}>
                            Timestamp missing
                          </span>
                        )}
                      </div>
                      {ev.note ? (
                        <p className="mt-0.5 text-[11px] text-[var(--text-dim)]">{ev.note}</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* --------------------------- SLA panel ----------------------------- */}
        <section aria-label="SLA performance">
          <div className="mb-2 flex items-center justify-between gap-2">
            <SectionLabel>SLA performance</SectionLabel>
            <span className="lm-badge" style={{ background: "#f973161a", color: "#fb923c" }}>
              Delivery attempts: {detail.attempts}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SlaCell
              label="Expected delivery"
              value={
                detail.expectedDeliveryMinutes != null
                  ? `Placed + ${fmtMinutes(detail.expectedDeliveryMinutes)} (SLA)`
                  : "—"
              }
            />
            <SlaCell label="Promise time" value={fmtDateTime(detail.promisedAt)} />
            <SlaCell
              label="Actual delivery"
              value={fmtMinutes(detail.actualDeliveryMinutes)}
              hint={fmtDateTime(detail.deliveredAt)}
            />
          </div>
        </section>

        {/* --------------------------- order info ---------------------------- */}
        <section aria-label="Order information">
          <SectionLabel>Order information</SectionLabel>
          <div className="grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
            <InfoRow label="Customer">
              <span className="block font-medium text-[var(--text-strong)]">{detail.customerName}</span>
              <span className="block text-[11px] text-[var(--text-dim)]">
                {detail.customerPhone} · {detail.customerArea}
              </span>
            </InfoRow>
            <InfoRow label="Hub">{detail.hubName}</InfoRow>
            <InfoRow label="Delivery Zone">{detail.zoneName}</InfoRow>
            {detail.express ? (
              <InfoRow label="Service">
                <span className="lm-badge" style={{ background: "#f973161a", color: "#fb923c" }}>
                  Express
                </span>
              </InfoRow>
            ) : null}
            <InfoRow label="Payment">
              <PaymentBadge method={detail.paymentMethod} status={detail.paymentStatus} />
            </InfoRow>
            <InfoRow label="Placed">
              <span className="tabular-nums">{fmtDateTime(detail.placedAt)}</span>
            </InfoRow>
            <InfoRow label="Dispatched">
              <span className="tabular-nums">{fmtDateTime(detail.dispatchedAt)}</span>
            </InfoRow>
            <InfoRow label="Delivered">
              <span className="tabular-nums">{fmtDateTime(detail.deliveredAt)}</span>
            </InfoRow>
            {detail.cancellationReason ? (
              <TintedRow tone="red" label="Cancellation reason">
                {detail.cancellationReason}
              </TintedRow>
            ) : null}
            {detail.failureReason ? (
              <TintedRow tone="red" label="Failure reason">
                {detail.failureReason}
              </TintedRow>
            ) : null}
            {detail.missingFields.length > 0 ? (
              <TintedRow tone="amber" label="Missing fields">
                {detail.missingFields.join(", ")}
              </TintedRow>
            ) : null}
          </div>
        </section>

        {/* ----------------------------- items ------------------------------- */}
        <section aria-label="Order items">
          <SectionLabel>Items</SectionLabel>
          <div className="lm-inset lm-scroll max-h-48 overflow-y-auto rounded-lg">
            <ul>
              {detail.items.map((it) => (
                <li
                  key={it.sku}
                  className="flex items-center justify-between gap-3 border-b px-3 py-2 last:border-b-0"
                  style={{ borderColor: "var(--line-faint)" }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[var(--text-strong)]">{it.name}</p>
                    <p className="text-[11px] text-[var(--text-dim)]">
                      {it.unit} · ×{it.qty}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-[var(--text-mid)]">
                    {fmtINR(it.lineTotal, false)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t px-3 py-2" style={{ borderColor: "var(--line)" }}>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-dim)]">Item total</span>
                <span className="font-medium tabular-nums text-[var(--text-mid)]">
                  {fmtINR(itemsTotal, false)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className="text-[var(--text-dim)]">Order value</span>
                <span className="font-semibold tabular-nums text-[var(--text-strong)]">
                  {fmtINR(detail.orderValue, false)}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        className="lm-scroll max-h-[85vh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-[var(--surface)] text-[var(--text-strong)] sm:max-w-2xl"
        style={{ background: "var(--surface)", borderColor: "var(--line)" }}
      >
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle className="font-bold text-[var(--text-strong)]">
              {detail?.orderNumber ?? orderId}
            </DialogTitle>
            {detail ? (
              <>
                <StatusBadge status={detail.status} />
                <SlaBadge state={detail.slaStatus} />
              </>
            ) : null}
          </div>
          <DialogDescription className="text-xs text-[var(--text-dim)]">
            Journey timeline, SLA performance and item breakdown for order{" "}
            {detail?.orderNumber ?? orderId}.
          </DialogDescription>
        </DialogHeader>

        {detail?.isDuplicate ? (
          <div
            className="rounded-lg border px-3 py-2 text-[11px] font-medium"
            style={{ background: "#f59e0b0d", borderColor: "#f59e0b40", color: "#fbbf24" }}
            role="status"
          >
            Duplicate record — shares business key {detail.orderNumber}; excluded from KPIs.
          </div>
        ) : null}

        {body}
      </DialogContent>
    </Dialog>
  );
}

export default OrderDetailDialog;
