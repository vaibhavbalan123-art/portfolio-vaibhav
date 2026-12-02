"use client";

/**
 * Shared UI primitives for the Last-Mile Control Centre.
 * Styled after the portfolio design system (charcoal surfaces, coral
 * accent, Geist type) using the scoped tokens from lastmile.css.
 */

import * as React from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, AlertTriangle, Inbox, RotateCcw, Loader2 } from "lucide-react";
import type { OrderStatus, Severity, PaymentStatus } from "./api-types";

/* ------------------------------- containers ------------------------------- */

export function LmCard({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`lm-card p-4 sm:p-5 ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className = "",
  bodyClassName = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`lm-card p-4 sm:p-5 ${className}`} aria-label={title}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text-strong)]">{title}</h3>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-[var(--text-dim)]">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  desc,
}: {
  eyebrow: string;
  title: string;
  desc?: string;
}) {
  return (
    <div className="mb-5">
      <div className="mb-2 flex items-center gap-3">
        <div className="h-7 w-1 rounded-full bg-[var(--accent)]" aria-hidden="true" />
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
          {eyebrow}
        </span>
      </div>
      <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-strong)]">{title}</h2>
      {desc ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-soft)]">{desc}</p> : null}
    </div>
  );
}

/* --------------------------------- states --------------------------------- */

export function LoadingBlock({ rows = 3, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`} role="status" aria-label="Loading data">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="lm-skeleton h-9 w-full" />
      ))}
      <span className="sr-only">Loading data…</span>
    </div>
  );
}

export function ChartSkeleton({ height = 260 }: { height?: number }) {
  return (
    <div className="lm-skeleton w-full" style={{ height }} role="status" aria-label="Loading chart">
      <span className="sr-only">Loading chart…</span>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  icon,
}: {
  title: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line)] px-6 py-10 text-center">
      <div className="text-[var(--text-dim)]">{icon ?? <Inbox className="h-7 w-7" aria-hidden="true" />}</div>
      <p className="text-sm font-medium text-[var(--text-mid)]">{title}</p>
      {hint ? <p className="max-w-sm text-xs text-[var(--text-dim)]">{hint}</p> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/25 bg-red-500/5 px-6 py-10 text-center"
    >
      <AlertTriangle className="h-7 w-7 text-red-400" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold text-[var(--text-strong)]">Something went wrong</p>
        <p className="mt-1 max-w-md text-xs text-[var(--text-soft)]">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--text-mid)] transition-colors hover:text-[var(--text-strong)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
        </button>
      ) : null}
    </div>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} aria-hidden="true" />;
}

/* --------------------------------- badges --------------------------------- */

const STATUS_STYLES: Record<OrderStatus, { bg: string; fg: string; border: string }> = {
  DELIVERED: { bg: "#10b9811a", fg: "#34d399", border: "#10b98140" },
  OUT_FOR_DELIVERY: { bg: "#f973161a", fg: "#fb923c", border: "#f9731640" },
  RIDER_ASSIGNED: { bg: "#f59e0b1a", fg: "#fbbf24", border: "#f59e0b40" },
  READY_FOR_DISPATCH: { bg: "#14b8a61a", fg: "#2dd4bf", border: "#14b8a640" },
  PACKED: { bg: "#a855f71a", fg: "#c084fc", border: "#a855f740" },
  CONFIRMED: { bg: "#eab3081a", fg: "#facc15", border: "#eab30840" },
  ORDER_PLACED: { bg: "#d1d5db14", fg: "#d1d5db", border: "#d1d5db30" },
  CANCELLED: { bg: "#71717a1a", fg: "#a1a1aa", border: "#71717a40" },
  FAILED_DELIVERY: { bg: "#ef44441a", fg: "#f87171", border: "#ef444440" },
};

const STATUS_LABELS: Record<OrderStatus, string> = {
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

export function StatusBadge({ status, className = "" }: { status: OrderStatus; className?: string }) {
  const s = STATUS_STYLES[status];
  return (
    <span className={`lm-badge ${className}`} style={{ background: s.bg, color: s.fg, borderColor: s.border }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.fg }} aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function statusLabel(status: OrderStatus): string {
  return STATUS_LABELS[status];
}

export const STATUS_COLORS = STATUS_STYLES;

export function PaymentBadge({ method, status }: { method: string; status: PaymentStatus }) {
  const style =
    status === "PAID" || status === "COD_COLLECTED"
      ? { bg: "#10b9811a", fg: "#34d399" }
      : status === "REFUNDED"
        ? { bg: "#a855f71a", fg: "#c084fc" }
        : { bg: "#f59e0b1a", fg: "#fbbf24" };
  const label = status.replace("_", " ");
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className="lm-badge" style={{ background: style.bg, color: style.fg }}>
        {label}
      </span>
      <span className="text-[var(--text-dim)]">· {method}</span>
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const map = {
    CRITICAL: { bg: "#ef444418", fg: "#f87171", border: "#ef444445" },
    WARNING: { bg: "#f59e0b18", fg: "#fbbf24", border: "#f59e0b45" },
    NORMAL: { bg: "#10b98118", fg: "#34d399", border: "#10b98145" },
  } as const;
  const s = map[severity];
  return (
    <span className="lm-badge" style={{ background: s.bg, color: s.fg, borderColor: s.border }}>
      <span className="h-1.5 w-1.5 rounded-full live-pulse-dot" style={{ background: s.fg }} aria-hidden="true" />
      {severity}
    </span>
  );
}

export function SlaBadge({
  state,
}: {
  state: "MET" | "BREACHED" | "AT_RISK" | "IN_FLIGHT" | "NOT_APPLICABLE";
}) {
  const map = {
    MET: "#34d399",
    BREACHED: "#f87171",
    AT_RISK: "#fbbf24",
    IN_FLIGHT: "#a1a1aa",
    NOT_APPLICABLE: "#71717a",
  } as const;
  return (
    <span className="lm-badge" style={{ background: `${map[state]}18`, color: map[state] }}>
      SLA {state.replace("_", " ").toLowerCase()}
    </span>
  );
}

export function DeltaPill({ value, goodWhen = "up", unit = "%" }: { value: number | null; goodWhen?: "up" | "down"; unit?: string }) {
  // null (no previous-period data — serialised from NaN) hides the pill.
  if (value == null || !Number.isFinite(value)) return null;
  const positive = value > 0;
  const good = goodWhen === "up" ? positive : !positive;
  const neutral = value === 0;
  const color = neutral ? "#a1a1aa" : good ? "#34d399" : "#f87171";
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
      style={{ background: `${color}14`, color }}
    >
      {positive ? "▲" : negative(value) ? "▼" : "•"} {Math.abs(value)}
      {/* units keep their conventional tight form only for % ("0.7%"),
          otherwise a space reads better ("0.7 pp" / "1 min") — F-2 */}
      {unit === "%" ? unit : ` ${unit}`}
    </span>
  );
}

function negative(v: number) {
  return v < 0;
}

/* --------------------------------- hooks ---------------------------------- */

/**
 * Ticking clock shared by live widgets — dispatch "waiting" chips and the
 * SLA Alerts relative timestamps. Cleans up its interval on unmount.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

/* ------------------------------ multi select ------------------------------ */

export interface MultiOption {
  value: string;
  label: string;
  hint?: string;
}

export function MultiSelect({
  label,
  options,
  selected,
  onToggle,
  onClear,
  className = "",
}: {
  label: string;
  options: MultiOption[];
  selected: string[];
  onToggle: (v: string) => void;
  onClear: () => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={`lm-chip ${selected.length ? "is-active" : ""} ${className}`} aria-expanded={open}>
          {label}
          {selected.length ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-black/25 px-1 text-[10px] font-bold">
              {selected.length}
            </span>
          ) : (
            <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="lm-scroll z-50 max-h-72 w-60 overflow-y-auto rounded-xl border p-1.5 shadow-xl"
          style={{ background: "var(--menu-bg)", borderColor: "var(--line)" }}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">{label}</span>
            {selected.length ? (
              <button type="button" className="text-[10px] font-medium text-[var(--accent)] hover:underline" onClick={onClear}>
                Clear
              </button>
            ) : null}
          </div>
          {options.map((o) => {
            const active = selected.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                onClick={() => onToggle(o.value)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-soft)]"
                aria-pressed={active}
              >
                {/* visual tick only — the row <button> owns the interaction;
                    a nested Checkbox.Root would render <button> inside <button> */}
                <span
                  aria-hidden="true"
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border"
                  style={{
                    borderColor: active ? "var(--accent)" : "var(--line-strong)",
                    background: active ? "var(--accent)" : "transparent",
                  }}
                >
                  {active ? (
                    <Check className="h-2.5 w-2.5 text-white" aria-hidden="true" />
                  ) : null}
                </span>
                <span className="flex-1 truncate text-[var(--text-mid)]">{o.label}</span>
                {o.hint ? <span className="text-[10px] text-[var(--text-dim)]">{o.hint}</span> : null}
              </button>
            );
          })}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
