"use client";

/**
 * Global filter bar — date presets / custom range, hub, zone and status
 * filters. Every tab of the control centre reacts to these.
 */

import * as React from "react";
import { CalendarDays, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  PRESETS,
  useDateWindow,
  useFilters,
  type Preset,
} from "./filter-store";
import { useMeta } from "./api";
import { MultiSelect } from "./ui";
import { STATUS_LABELS, type OrderStatus } from "./api-types";
import { fmtDate, fromDateInputValue, toDateInputValue } from "./format";

const STATUS_ORDER: OrderStatus[] = [
  "DELIVERED",
  "OUT_FOR_DELIVERY",
  "RIDER_ASSIGNED",
  "READY_FOR_DISPATCH",
  "PACKED",
  "CONFIRMED",
  "ORDER_PLACED",
  "FAILED_DELIVERY",
  "CANCELLED",
];

export function FilterBar() {
  const meta = useMeta();
  const theme = useFilters((s) => s.theme);
  const preset = useFilters((s) => s.preset);
  const customFrom = useFilters((s) => s.customFrom);
  const customTo = useFilters((s) => s.customTo);
  const setPreset = useFilters((s) => s.setPreset);
  const setCustomRange = useFilters((s) => s.setCustomRange);
  const hubs = useFilters((s) => s.hubs);
  const zones = useFilters((s) => s.zones);
  const statuses = useFilters((s) => s.statuses);
  const toggleHub = useFilters((s) => s.toggleHub);
  const toggleZone = useFilters((s) => s.toggleZone);
  const toggleStatus = useFilters((s) => s.toggleStatus);
  const reset = useFilters((s) => s.reset);
  const { from, to } = useDateWindow();

  const [fromDraft, setFromDraft] = React.useState<string | null>(null);
  const [toDraft, setToDraft] = React.useState<string | null>(null);

  const activeCount = hubs.length + zones.length + statuses.length;
  const bounds = meta.data?.dateBounds;

  /** Day-granular (IST) equivalent of a window bound — matches setCustomRange. */
  const toDayStart = (ms: number) => fromDateInputValue(toDateInputValue(ms));

  // Apply per field (F-6): an edited bound is used as-is, an untouched bound
  // keeps its value from the current window — nothing is silently discarded.
  // from ≤ to is still enforced; on an invalid pair the drafts are kept in
  // the inputs so the user can correct them.
  const applyDraft = () => {
    if (fromDraft == null && toDraft == null) return;
    const nextFrom = fromDraft != null ? fromDateInputValue(fromDraft) : toDayStart(from);
    const nextTo = toDraft != null ? fromDateInputValue(toDraft) : toDayStart(to);
    if (Number.isFinite(nextFrom) && Number.isFinite(nextTo) && nextFrom <= nextTo) {
      setCustomRange(nextFrom, nextTo);
      setFromDraft(null);
      setToDraft(null);
    }
  };

  return (
    <div
      className="sticky z-30 border-b"
      style={{
        // Sit exactly below the measured header (title row + tabs) so the
        // whole bar stays visible and clickable when scrolled (F-1).
        top: "var(--lm-header-h, 94px)",
        background: "var(--header-bg)",
        backdropFilter: "blur(12px)",
        borderColor: "var(--line)",
      }}
      role="group"
      aria-label="Global dashboard filters"
    >
      <div className="container mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6">
        <SlidersHorizontal className="mr-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-dim)]" aria-hidden="true" />

        {/* date presets */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date range presets">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`lm-chip ${preset === p.id ? "is-active" : ""}`}
              aria-pressed={preset === p.id}
            >
              {p.label}
            </button>
          ))}
          <div className="flex items-center gap-1.5">
            <CalendarDays className="ml-1 h-3.5 w-3.5 text-[var(--text-dim)]" aria-hidden="true" />
            <input
              type="date"
              aria-label="Custom start date"
              className="h-7 rounded-md border bg-transparent px-1.5 text-xs"
              style={{ borderColor: "var(--line)", color: "var(--text-mid)", colorScheme: theme }}
              value={fromDraft ?? (customFrom != null && preset === "custom" ? toDateInputValue(customFrom) : toDateInputValue(from))}
              min={bounds ? toDateInputValue(bounds.min) : undefined}
              max={bounds ? toDateInputValue(bounds.max) : undefined}
              onChange={(e) => setFromDraft(e.target.value || null)}
              onBlur={applyDraft}
              onKeyDown={(e) => e.key === "Enter" && applyDraft()}
            />
            <span className="text-[var(--text-dim)]">–</span>
            <input
              type="date"
              aria-label="Custom end date"
              className="h-7 rounded-md border bg-transparent px-1.5 text-xs"
              style={{ borderColor: "var(--line)", color: "var(--text-mid)", colorScheme: theme }}
              value={toDraft ?? (customTo != null && preset === "custom" ? toDateInputValue(customTo) : toDateInputValue(to))}
              min={bounds ? toDateInputValue(bounds.min) : undefined}
              max={bounds ? toDateInputValue(bounds.max) : undefined}
              onChange={(e) => setToDraft(e.target.value || null)}
              onBlur={applyDraft}
              onKeyDown={(e) => e.key === "Enter" && applyDraft()}
            />
            {preset !== "custom" ? null : (
              <span className="lm-chip is-active">Custom</span>
            )}
          </div>
        </div>

        <span className="hidden h-5 w-px bg-[var(--line)] md:block" aria-hidden="true" />

        {/* dimension filters */}
        <MultiSelect
          label="Hubs"
          options={(meta.data?.hubs ?? []).map((h) => ({ value: h.id, label: h.name, hint: h.city }))}
          selected={hubs}
          onToggle={toggleHub}
          onClear={() => useFilters.getState().setHubs([])}
        />
        <MultiSelect
          label="Zones"
          options={(meta.data?.zones ?? []).map((z) => ({ value: z.id, label: z.name }))}
          selected={zones}
          onToggle={toggleZone}
          onClear={() => useFilters.getState().setZones([])}
        />
        <MultiSelect
          label="Status"
          options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
          selected={statuses}
          onToggle={(v) => toggleStatus(v as OrderStatus)}
          onClear={() => useFilters.getState().setStatuses([])}
        />

        {activeCount > 0 || preset !== "7d" ? (
          <button
            type="button"
            onClick={reset}
            className="lm-chip"
            title="Reset all filters"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset
          </button>
        ) : null}

        <span className="ml-auto hidden text-[11px] text-[var(--text-dim)] lg:block" aria-live="polite">
          {fmtDate(from)} – {fmtDate(to)}
          {activeCount ? ` · ${activeCount} filter${activeCount > 1 ? "s" : ""} active` : " · all hubs & zones"}
        </span>
      </div>
    </div>
  );
}

export type { Preset };
