"use client";

/** IST-aware formatters matching the portfolio's numeric styling. */

const MINUTE = 60_000;

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
});
const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const dayFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
});

export function fmtDate(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return dateFmt.format(new Date(ms));
}

export function fmtTime(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return timeFmt.format(new Date(ms));
}

export function fmtDateTime(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return `${fmtDate(ms)}, ${fmtTime(ms)}`;
}

export function fmtDay(ms: number): string {
  return dayFmt.format(new Date(ms));
}

export function fmtNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-IN").format(Math.round(n));
}

/** Indian short scale: K / L (lakh) / Cr (crore). Negative values render the
 *  sign before the rupee symbol — "−₹15.0K", never "₹-15.0K" (F-8). */
export function fmtINR(n: number | null | undefined, compact = true): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n < 0 ? "\u2212" : "";
  const abs = Math.abs(n);
  if (!compact || abs < 1000) return `${sign}₹${fmtNumber(abs)}`;
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

export function fmtMinutes(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return "—";
  const v = Math.round(m);
  if (v < 60) return `${v}m`;
  return `${Math.floor(v / 60)}h ${v % 60}m`;
}

export function relativeMinutes(ms: number | null | undefined, now = Date.now()): string {
  if (ms == null) return "—";
  const diff = Math.round((now - ms) / MINUTE);
  if (diff < 1) return "just now";
  if (diff < 60) return `${diff}m ago`;
  const h = Math.floor(diff / 60);
  return `${h}h ${diff % 60}m ago`;
}

/** yyyy-mm-dd in IST — for <input type="date"> values. */
export function toDateInputValue(ms: number): string {
  return new Date(ms + 5.5 * 60 * 60_000).toISOString().slice(0, 10);
}

/** epoch ms from a yyyy-mm-dd IST date (start of that IST day). */
export function fromDateInputValue(v: string): number {
  return new Date(`${v}T00:00:00+05:30`).getTime();
}
